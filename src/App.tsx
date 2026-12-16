import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Upload } from 'lucide-react';
import type {
  AgentCapturedFrame,
  AgentCommand,
  AgentSessionLogEntry,
  Clip,
  InOutRange,
  RcPlugin,
  LeftPanelTab,
  Locale,
  MediaAsset,
  PreviewQuality,
  ProjectDocument,
  ProjectSettings,
  ResolutionPresetId,
  RustCutAgentBridge,
  TemplateDocument,
  TextPresetDefinition,
  ThemeMode,
  TrackType,
  TransformConfig,
  TransitionType,
} from './types/editor';
import { DICTIONARY } from './data/i18n';
import {
  BUILTIN_TEMPLATES,
  DEFAULT_COLOR_GRADE,
  DEFAULT_TRACKS,
  DEFAULT_TRANSFORM,
  INITIAL_MEDIA_ASSETS,
  INITIAL_PLUGINS,
  RESOLUTION_PRESETS,
  TEXT_PRESETS,
} from './data/presets';
import {
  addDynamicTrack,
  addOrUpdateMarker,
  convertProjectToTemplate,
  copyClipsToClipboard,
  evaluateActiveClipsAtTime,
  findAdjacentMarkerTime,
  getTimelineDuration,
  instantiateTemplateToProject,
  moveClipsByDelta,
  parseProjectFile,
  parseTemplateFile,
  pasteClipsAtTime,
  removeDynamicTrack,
  removeMarker,
  replaceSlotMedia,
  rippleDeleteClips,
  serializeProjectFile,
  serializeTemplateFile,
  setInOutPoint,
  splitClipAtTime,
  validateAndParsePluginFile,
} from './engine/timelineEngine';
import { parseCubeLut } from './engine/lutParser';
import {
  createHistory,
  pushHistory,
  redoHistory,
  replacePresent,
  undoHistory,
  type HistoryState,
} from './engine/history';
import { classifyDroppedFile, computeNextShuttleRate } from './engine/shortcuts';
import { clamp, roundPrecision, stepFrame } from './engine/timecode';
import {
  getPreviewCanvasDimensions,
  renderFrameToCanvas,
  type MediaElementCache,
  type RgbHistogramBins,
} from './engine/canvasRenderer';
import {
  computeDeterministicStereoMeter,
  DEFAULT_AUDIO_CONFIG,
  generateSyntheticWaveformPeaks,
  type StereoMeterReading,
} from './engine/audioEngine';
import { RustCutAudioEngine } from './engine/webAudioPlayer';
import {
  createNestedProjectClip,
  evaluateAudioClipsWithNested,
  getProjectContentDuration,
  MAX_NEST_DEPTH,
  resolveLinkedProject,
  syncProjectLinkedClips,
  wouldCreateProjectCycle,
} from './engine/nestedProjectEngine';
import {
  DEMO_AUDIT_WORKSHOP_ID,
  DEMO_STAGE2_LIVELINK_ID,
  SEED_STAGE1_PROJECT_ID,
  loadSavedProjects,
  saveProjectsToStorage,
  upsertProjectInLibrary,
} from './engine/projectLibraryStore';
import { evaluateTransformAtLocalTime, upsertKeyframe } from './engine/keyframeEngine';
import {
  parseSubtitleFile,
  serializeClipsToSrt,
  serializeClipsToVtt,
  subtitleCuesToTextClips,
} from './engine/subtitleEngine';
import {
  buildTimelineDigest,
  executeAgentBatch,
  getAgentToolManifest,
} from './engine/agentEngine';
import {
  buildAutoFixBatch,
  getProjectJsonSchema,
  validateProjectDocument,
} from './engine/agentSchemaEngine';
import {
  attachAgentPostMessageBridge,
  registerWebMcpTools,
} from './engine/agentTransport';
import {
  OnboardingScreen,
  type DemoProjectEntry,
  type RecentProjectEntry,
} from './components/OnboardingScreen';
import { SettingsModal } from './components/SettingsModal';
import { ShortcutsModal } from './components/ShortcutsModal';
import { TemplateGalleryModal } from './components/TemplateGalleryModal';
import { TopBar } from './components/TopBar';
import { LeftLibraryPanel } from './components/LeftLibraryPanel';
import { PreviewMonitor } from './components/PreviewMonitor';
import { PrecisionInspector } from './components/PrecisionInspector';
import { TimelinePanel } from './components/TimelinePanel';
import { ExportModal, type RenderVideoOptions } from './components/ExportModal';
import { PluginBuilderModal } from './components/PluginBuilderModal';
import { AgentSchemaModal, AuditAutomationDrawer } from './components/AgentBridgeModal';
import { createEmptyBlankProject } from './engine/exportEstimator';

const RECENT_STORAGE_KEY = 'rustcut_recent_projects_v1';
const TAB_ORDER: LeftPanelTab[] = ['templates', 'media', 'text', 'transitions', 'color', 'plugins'];

function downloadTextFile(filename: string, content: string, mime = 'application/json') {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

function createInitialProject(): ProjectDocument {
  const initialTemplate = BUILTIN_TEMPLATES[0];
  return instantiateTemplateToProject(
    initialTemplate,
    INITIAL_MEDIA_ASSETS,
    initialTemplate.nameId
  );
}

function createBlankProject(
  locale: Locale,
  resolutionId: ResolutionPresetId = '4k-uhd',
  fps: 24 | 30 | 60 = 30
): ProjectDocument {
  return createEmptyBlankProject({
    locale,
    resolutionId,
    fps,
    tracks: DEFAULT_TRACKS,
    media: INITIAL_MEDIA_ASSETS,
  });
}

function loadRecentProjects(): RecentProjectEntry[] {
  try {
    const raw = window.localStorage.getItem(RECENT_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.slice(0, 6) : [];
  } catch {
    return [];
  }
}

export default function App() {
  const [showOnboarding, setShowOnboarding] = useState<boolean>(() => {
    if (typeof window === 'undefined') return true;
    const params = new URLSearchParams(window.location.search);
    return !params.has('autostart');
  });

  const [locale, setLocale] = useState<Locale>('id');
  const [theme, setTheme] = useState<ThemeMode>('dark');
  const [leftTab, setLeftTab] = useState<LeftPanelTab>('templates');
  const [leftCollapsed, setLeftCollapsed] = useState(false);
  const [rightCollapsed, setRightCollapsed] = useState(false);
  const [timelineCollapsed, setTimelineCollapsed] = useState(false);

  // Draggable Desktop Panel Dimensions & Controlled Timeline Zoom
  const [leftWidth, setLeftWidth] = useState(312);
  const [rightWidth, setRightWidth] = useState(292);
  const [timelineHeight, setTimelineHeight] = useState(286);
  const [timelineZoomPps, setTimelineZoomPps] = useState(74);

  const [templates, setTemplates] = useState<TemplateDocument[]>(BUILTIN_TEMPLATES);
  const [history, setHistory] = useState<HistoryState<ProjectDocument>>(() =>
    createHistory(createInitialProject())
  );
  const [recentProjects, setRecentProjects] = useState<RecentProjectEntry[]>(loadRecentProjects);
  const [savedProjects, setSavedProjects] = useState<ProjectDocument[]>(loadSavedProjects);
  const [plugins, setPlugins] = useState<RcPlugin[]>(INITIAL_PLUGINS);
  const [selectedClipIds, setSelectedClipIds] = useState<string[]>(['hom-v1-1']);
  const [clipboardClips, setClipboardClips] = useState<Clip[]>([]);
  const [currentTime, setCurrentTime] = useState(1.2);
  const [isPlaying, setIsPlaying] = useState(false);
  const [playbackRate, setPlaybackRate] = useState(1);
  const [masterVolume, setMasterVolume] = useState(1);
  const [masterMuted, setMasterMuted] = useState(false);
  const [liveStereoMeter, setLiveStereoMeter] = useState<StereoMeterReading | null>(null);
  const [lutSplitEnabled, setLutSplitEnabled] = useState(false);
  const [histogram, setHistogram] = useState<RgbHistogramBins | null>(null);

  const [settingsModalOpen, setSettingsModalOpen] = useState(false);
  const [shortcutsModalOpen, setShortcutsModalOpen] = useState(false);
  const [exportModalOpen, setExportModalOpen] = useState(false);
  const [exportModalInitialTab, setExportModalInitialTab] = useState<'video' | 'files'>('video');
  const [pluginModalOpen, setPluginModalOpen] = useState(false);
  const [templateGalleryModalOpen, setTemplateGalleryModalOpen] = useState(false);
  const [automationDrawerOpen, setAutomationDrawerOpen] = useState(false);
  const [agentSchemaModalOpen, setAgentSchemaModalOpen] = useState(false);
  const [globalFileDragActive, setGlobalFileDragActive] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [hasVisitedWorkspace, setHasVisitedWorkspace] = useState<boolean>(() => !showOnboarding);
  const [lastSavedSnapshot, setLastSavedSnapshot] = useState<ProjectDocument>(() => history.present);

  const project = history.present;
  const hasUnsavedChanges = project !== lastSavedSnapshot;
  const canUndo = history.past.length > 0;
  const canRedo = history.future.length > 0;

  const openExportModal = useCallback((tab: 'video' | 'files' = 'video') => {
    setExportModalInitialTab(tab);
    setExportModalOpen(true);
  }, []);

  const setSelectedClipId = useCallback((id: string | null) => {
    setSelectedClipIds(id ? [id] : []);
  }, []);

  const selectedClipId = selectedClipIds[selectedClipIds.length - 1] ?? null;

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const mediaCacheRef = useRef<MediaElementCache>({
    images: new Map(),
    videos: new Map(),
  });
  const audioEngineRef = useRef<RustCutAudioEngine | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const lastContinuousEditTsRef = useRef<number>(0);
  const dragDepthRef = useRef(0);
  const currentTimeRef = useRef(currentTime);
  currentTimeRef.current = currentTime;
  const savedProjectsRef = useRef(savedProjects);
  savedProjectsRef.current = savedProjects;
  const lastSyncedProjectRef = useRef<ProjectDocument | null>(null);
  const audioWasPlayingRef = useRef(false);
  const liveMeterActiveRef = useRef(false);

  if (!audioEngineRef.current && typeof window !== 'undefined') {
    audioEngineRef.current = new RustCutAudioEngine();
  }

  useEffect(() => {
    return () => {
      audioEngineRef.current?.dispose();
      audioEngineRef.current = null;
    };
  }, []);

  const t = DICTIONARY[locale];
  const totalDuration = useMemo(() => getTimelineDuration(project.clips), [project.clips]);
  const projectMarkers = useMemo(() => project.markers ?? [], [project.markers]);
  const projectInOutRange = useMemo<InOutRange>(
    () => project.inOutRange ?? { inTime: null, outTime: null },
    [project.inOutRange]
  );
  const selectedClip = useMemo(
    () => project.clips.find((c) => c.id === selectedClipId) ?? null,
    [project.clips, selectedClipId]
  );
  const videoSlotClips = useMemo(
    () =>
      project.clips
        .filter((c) => c.type === 'video' && Boolean(c.slotId) && !c.linkedProjectId)
        .sort((a, b) => a.startTime - b.startTime),
    [project.clips]
  );
  const textSlotClips = useMemo(
    () =>
      project.clips
        .filter((c) => c.type === 'text')
        .sort((a, b) => a.startTime - b.startTime),
    [project.clips]
  );
  const colorClips = useMemo(
    () => project.clips.filter((c) => c.type === 'color'),
    [project.clips]
  );
  const resolutionSpec = useMemo(
    () =>
      RESOLUTION_PRESETS.find((r) => r.id === project.settings.resolutionId) ??
      RESOLUTION_PRESETS[0],
    [project.settings.resolutionId]
  );
  const linkedProjectsMap = useMemo(() => {
    const map = new Map<string, ProjectDocument>();
    for (const saved of savedProjects) {
      map.set(saved.id, saved);
    }
    map.set(project.id, project);
    return map;
  }, [savedProjects, project]);

  // Keep saved project library in sync when editing a project that is already in the library (debounced to prevent rapid drag thrashing)
  useEffect(() => {
    if (lastSyncedProjectRef.current === project) return;
    const currentLibrary = savedProjectsRef.current;
    const existing = currentLibrary.find((p) => p.id === project.id);
    if (!existing) {
      lastSyncedProjectRef.current = project;
      return;
    }
    if (
      existing.name === project.name &&
      existing.clips === project.clips &&
      existing.tracks === project.tracks &&
      existing.media === project.media &&
      existing.settings === project.settings &&
      existing.markers === project.markers &&
      existing.inOutRange === project.inOutRange
    ) {
      lastSyncedProjectRef.current = project;
      return;
    }
    const timer = window.setTimeout(() => {
      lastSyncedProjectRef.current = project;
      const latestLibrary = savedProjectsRef.current;
      if (!latestLibrary.some((p) => p.id === project.id)) return;
      const next = upsertProjectInLibrary(latestLibrary, project);
      saveProjectsToStorage(next);
      setSavedProjects(next);
    }, 180);
    return () => window.clearTimeout(timer);
  }, [project]);

  const deterministicStereoMeter = useMemo(() => {
    const { activeClips, mediaMap: combinedMedia } = evaluateAudioClipsWithNested(
      project,
      currentTime,
      linkedProjectsMap
    );
    return computeDeterministicStereoMeter(activeClips, combinedMedia, masterVolume, masterMuted);
  }, [project, currentTime, linkedProjectsMap, masterVolume, masterMuted]);

  const stereoMeter = useMemo<StereoMeterReading>(() => {
    if (masterMuted) {
      return { leftDb: -60, rightDb: -60, leftNorm: 0, rightNorm: 0, peakClip: false };
    }
    if (
      isPlaying &&
      liveStereoMeter &&
      (liveStereoMeter.leftNorm > 0.01 || liveStereoMeter.rightNorm > 0.01)
    ) {
      return liveStereoMeter;
    }
    return deterministicStereoMeter;
  }, [isPlaying, masterMuted, liveStereoMeter, deterministicStereoMeter]);

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToastMessage(null), 3000);
  }, []);

  const recordRecentProject = useCallback((doc: ProjectDocument) => {
    const res =
      RESOLUTION_PRESETS.find((r) => r.id === doc.settings.resolutionId) ?? RESOLUTION_PRESETS[0];
    const entry: RecentProjectEntry = {
      id: doc.id,
      name: doc.name,
      resolutionLabel: res.label,
      fps: doc.settings.fps,
      updatedAt: new Date().toISOString(),
      templateOriginId: doc.templateOriginId,
    };
    setRecentProjects((prev) => {
      const next = [entry, ...prev.filter((item) => item.id !== entry.id)].slice(0, 6);
      try {
        window.localStorage.setItem(RECENT_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // Ignore storage quota errors
      }
      return next;
    });
  }, []);

  // Discrete history mutation (Undoable)
  const commitProject = useCallback((updater: (prev: ProjectDocument) => ProjectDocument) => {
    lastContinuousEditTsRef.current = 0;
    setHistory((prev) => {
      const next = updater(prev.present);
      if (next === prev.present) return prev;
      return pushHistory(prev, next);
    });
  }, []);

  // Continuous scrubbing / dragging mutation (coalesces rapid events within 450ms into 1 undo step)
  const updateProjectContinuous = useCallback(
    (updater: (prev: ProjectDocument) => ProjectDocument) => {
      const now = Date.now();
      const shouldPush = now - lastContinuousEditTsRef.current > 450;
      lastContinuousEditTsRef.current = now;
      setHistory((prev) => {
        const next = updater(prev.present);
        if (next === prev.present) return prev;
        return shouldPush ? pushHistory(prev, next) : replacePresent(prev, next);
      });
    },
    []
  );

  const handleUndo = useCallback(() => {
    setHistory((prev) => undoHistory(prev));
  }, []);

  const handleRedo = useCallback(() => {
    setHistory((prev) => redoHistory(prev));
  }, []);

  // Sync dark/light mode class on <html>
  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    root.lang = locale;
  }, [theme, locale]);

  // Smooth playback loop supporting J/K/L variable-speed, reverse shuttle, and active In/Out range
  useEffect(() => {
    if (!isPlaying || playbackRate === 0) return;
    let rafId = 0;
    let cancelled = false;
    let lastTs = performance.now();
    const rangeEnd =
      projectInOutRange.outTime !== null &&
      projectInOutRange.outTime > (projectInOutRange.inTime ?? 0)
        ? Math.min(totalDuration, projectInOutRange.outTime)
        : totalDuration;
    const rangeStart = projectInOutRange.inTime !== null ? Math.max(0, projectInOutRange.inTime) : 0;

    const tick = (now: number) => {
      if (cancelled) return;
      const dt = Math.min(0.1, (now - lastTs) / 1000) * playbackRate;
      lastTs = now;
      const prev = currentTimeRef.current;
      const next = prev + dt;

      const stopCap =
        projectInOutRange.outTime !== null && prev <= rangeEnd + 0.05 ? rangeEnd : totalDuration;
      if (next >= stopCap && playbackRate > 0) {
        currentTimeRef.current = stopCap;
        setCurrentTime(stopCap);
        setIsPlaying(false);
        setPlaybackRate(1);
        return;
      }

      const stopFloor =
        projectInOutRange.inTime !== null && prev >= rangeStart - 0.05 ? rangeStart : 0;
      if (next <= stopFloor && playbackRate < 0) {
        currentTimeRef.current = stopFloor;
        setCurrentTime(stopFloor);
        setIsPlaying(false);
        setPlaybackRate(1);
        return;
      }

      const rounded = roundPrecision(next, 3);
      currentTimeRef.current = rounded;
      setCurrentTime(rounded);
      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => {
      cancelled = true;
      window.cancelAnimationFrame(rafId);
    };
  }, [isPlaying, playbackRate, totalDuration, projectInOutRange]);

  // Synchronize Web Audio multi-track engine with playback state (no synchronous setState on scrub)
  useEffect(() => {
    const engine = audioEngineRef.current;
    if (!engine) return;
    if (showOnboarding || !isPlaying || playbackRate <= 0) {
      if (audioWasPlayingRef.current) {
        audioWasPlayingRef.current = false;
        engine.stopAll();
      }
      if (liveMeterActiveRef.current) {
        liveMeterActiveRef.current = false;
        setLiveStereoMeter(null);
      }
      return;
    }
    audioWasPlayingRef.current = true;
    engine.syncPlayback(
      project,
      currentTime,
      isPlaying,
      playbackRate,
      masterVolume,
      masterMuted,
      linkedProjectsMap
    );
  }, [
    showOnboarding,
    project,
    currentTime,
    isPlaying,
    playbackRate,
    masterVolume,
    masterMuted,
    linkedProjectsMap,
  ]);

  // Poll live Web Audio stereo meter only while actively playing
  useEffect(() => {
    if (showOnboarding || !isPlaying || playbackRate <= 0) return;
    const intervalId = window.setInterval(() => {
      const engine = audioEngineRef.current;
      if (!engine) return;
      const live = engine.getLiveStereoLevels();
      if (!live) return;
      liveMeterActiveRef.current = true;
      setLiveStereoMeter((prev) => {
        if (
          prev &&
          Math.abs(prev.leftNorm - live.leftNorm) < 0.005 &&
          Math.abs(prev.rightNorm - live.rightNorm) < 0.005 &&
          prev.peakClip === live.peakClip
        ) {
          return prev;
        }
        return live;
      });
    }, 75);
    return () => window.clearInterval(intervalId);
  }, [showOnboarding, isPlaying, playbackRate]);

  // Panel Resize Splitters
  const startSplitterDrag = (
    e: React.PointerEvent,
    axis: 'left' | 'right' | 'timeline'
  ) => {
    e.preventDefault();
    const startX = e.clientX;
    const startY = e.clientY;
    const initVal =
      axis === 'left' ? leftWidth : axis === 'right' ? rightWidth : timelineHeight;

    const onMove = (ev: PointerEvent) => {
      if (axis === 'left') {
        setLeftWidth(clamp(Math.round(initVal + (ev.clientX - startX)), 250, 420));
      } else if (axis === 'right') {
        setRightWidth(clamp(Math.round(initVal - (ev.clientX - startX)), 250, 400));
      } else {
        setTimelineHeight(clamp(Math.round(initVal - (ev.clientY - startY)), 175, 420));
      }
    };

    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  const handleUpdateClip = useCallback(
    (clipId: string, updater: (clip: Clip) => Clip) => {
      updateProjectContinuous((prev) => ({
        ...prev,
        clips: prev.clips.map((c) => (c.id === clipId ? updater(c) : c)),
      }));
    },
    [updateProjectContinuous]
  );

  const handleUpdateClipTransform = useCallback(
    (clipId: string, patch: Partial<TransformConfig>) => {
      updateProjectContinuous((prev) => ({
        ...prev,
        clips: prev.clips.map((c) => {
          if (c.id !== clipId) return c;
          if (c.keyframes && c.keyframes.length > 0) {
            const localT = clamp(currentTime - c.startTime, 0, c.duration);
            const evaluated = evaluateTransformAtLocalTime(c.transform, c.keyframes, localT);
            const merged = { ...evaluated, ...patch };
            return {
              ...c,
              transform: {
                ...c.transform,
                ...(patch.flipH !== undefined ? { flipH: patch.flipH } : {}),
                ...(patch.flipV !== undefined ? { flipV: patch.flipV } : {}),
              },
              keyframes: upsertKeyframe(
                c.keyframes,
                localT,
                {
                  x: merged.x,
                  y: merged.y,
                  scale: merged.scale,
                  rotation: merged.rotation,
                  opacity: merged.opacity,
                },
                c.transitionEasing,
                c.duration
              ),
            };
          }
          return { ...c, transform: { ...c.transform, ...patch } };
        }),
      }));
    },
    [currentTime, updateProjectContinuous]
  );

  const handleResetClipTransform = useCallback(
    (clipId: string) => {
      commitProject((prev) => ({
        ...prev,
        clips: prev.clips.map((c) =>
          c.id === clipId
            ? { ...c, transform: { ...DEFAULT_TRANSFORM }, keyframes: undefined }
            : c
        ),
      }));
    },
    [commitProject]
  );

  const handleUpdateSettings = useCallback(
    (patch: Partial<ProjectSettings>) => {
      commitProject((prev) => ({
        ...prev,
        settings: { ...prev.settings, ...patch },
      }));
    },
    [commitProject]
  );

  const handleSplitSelected = useCallback(() => {
    if (selectedClipIds.length === 0) return;
    commitProject((prev) => {
      const lockedSet = new Set(prev.tracks.filter((tr) => tr.locked).map((tr) => tr.id));
      let nextClips = prev.clips;
      for (const cid of selectedClipIds) {
        const target = nextClips.find((c) => c.id === cid);
        if (!target || lockedSet.has(target.trackId)) continue;
        nextClips = splitClipAtTime(nextClips, cid, currentTime);
      }
      return nextClips === prev.clips ? prev : { ...prev, clips: nextClips };
    });
  }, [selectedClipIds, currentTime, commitProject]);

  const handleDuplicateSelected = useCallback(() => {
    if (selectedClipIds.length === 0) return;
    const copied = copyClipsToClipboard(project.clips, selectedClipIds);
    if (copied.length === 0) return;
    const maxEnd = roundPrecision(
      copied.reduce((acc, c) => Math.max(acc, c.startTime + c.duration), 0),
      3
    );
    const seed = Date.now();
    const preview = pasteClipsAtTime(project.clips, copied, maxEnd, project.tracks, seed);
    if (preview.pastedIds.length === 0) return;
    commitProject((prev) => ({
      ...prev,
      clips: pasteClipsAtTime(prev.clips, copied, maxEnd, prev.tracks, seed).clips,
    }));
    setSelectedClipIds(preview.pastedIds);
  }, [selectedClipIds, project.clips, project.tracks, commitProject]);

  const handleCopySelected = useCallback(() => {
    if (selectedClipIds.length === 0) return;
    const copied = copyClipsToClipboard(project.clips, selectedClipIds);
    if (copied.length === 0) return;
    setClipboardClips(copied);
    showToast(
      locale === 'id' ? `Menyalin ${copied.length} klip` : `Copied ${copied.length} clip(s)`
    );
  }, [selectedClipIds, project.clips, locale, showToast]);

  const handlePasteAtPlayhead = useCallback(() => {
    if (clipboardClips.length === 0) return;
    const seed = Date.now();
    const preview = pasteClipsAtTime(project.clips, clipboardClips, currentTime, project.tracks, seed);
    if (preview.pastedIds.length === 0) return;
    commitProject((prev) => ({
      ...prev,
      clips: pasteClipsAtTime(prev.clips, clipboardClips, currentTime, prev.tracks, seed).clips,
    }));
    setSelectedClipIds(preview.pastedIds);
    showToast(
      locale === 'id'
        ? `Menempel ${preview.pastedIds.length} klip`
        : `Pasted ${preview.pastedIds.length} clip(s)`
    );
  }, [clipboardClips, project.clips, project.tracks, currentTime, commitProject, locale, showToast]);

  const handleDeleteSelected = useCallback(() => {
    if (selectedClipIds.length === 0) return;
    const targetSet = new Set(selectedClipIds);
    commitProject((prev) => {
      const lockedSet = new Set(prev.tracks.filter((tr) => tr.locked).map((tr) => tr.id));
      const nextClips = prev.clips.filter(
        (c) => !(targetSet.has(c.id) && !lockedSet.has(c.trackId))
      );
      return nextClips.length === prev.clips.length ? prev : { ...prev, clips: nextClips };
    });
    setSelectedClipIds([]);
  }, [selectedClipIds, commitProject]);

  const handleRippleDeleteSelected = useCallback(() => {
    if (selectedClipIds.length === 0) return;
    commitProject((prev) => {
      const lockedSet = new Set(prev.tracks.filter((tr) => tr.locked).map((tr) => tr.id));
      const nextClips = rippleDeleteClips(prev.clips, selectedClipIds, lockedSet);
      return nextClips === prev.clips ? prev : { ...prev, clips: nextClips };
    });
    setSelectedClipIds([]);
    showToast(locale === 'id' ? 'Ripple delete selesai' : 'Ripple deleted');
  }, [selectedClipIds, commitProject, locale, showToast]);

  const handleBatchSetClipStartTimes = useCallback(
    (startTimesById: Record<string, number>) => {
      const keys = Object.keys(startTimesById);
      if (keys.length === 0) return;
      updateProjectContinuous((prev) => ({
        ...prev,
        clips: prev.clips.map((c) =>
          Object.prototype.hasOwnProperty.call(startTimesById, c.id)
            ? { ...c, startTime: startTimesById[c.id] }
            : c
        ),
      }));
    },
    [updateProjectContinuous]
  );

  const handleAddTrack = useCallback(
    (type: TrackType) => {
      const preview = addDynamicTrack(project.tracks, type);
      commitProject((prev) => {
        const res = addDynamicTrack(prev.tracks, type);
        return { ...prev, tracks: res.tracks };
      });
      showToast(`+ Track ${preview.newTrack.code}`);
    },
    [project.tracks, commitProject, showToast]
  );

  const handleRemoveTrack = useCallback(
    (trackId: string) => {
      const removedTrack = project.tracks.find((tr) => tr.id === trackId);
      commitProject((prev) => {
        const res = removeDynamicTrack(prev.tracks, prev.clips, trackId);
        if (!res.removed) return prev;
        return { ...prev, tracks: res.tracks, clips: res.clips };
      });
      setSelectedClipIds((prevSel) => {
        const deletedClipIds = new Set(
          project.clips.filter((c) => c.trackId === trackId).map((c) => c.id)
        );
        return prevSel.filter((id) => !deletedClipIds.has(id));
      });
      if (removedTrack) {
        showToast(
          locale === 'id'
            ? `Track ${removedTrack.code} dihapus`
            : `Removed track ${removedTrack.code}`
        );
      }
    },
    [project.tracks, project.clips, commitProject, locale, showToast]
  );

  const handleAddMarker = useCallback(() => {
    commitProject((prev) => ({
      ...prev,
      markers: addOrUpdateMarker(prev.markers ?? [], currentTime),
    }));
    showToast(`Marker @ ${currentTime.toFixed(2)}s`);
  }, [currentTime, commitProject, showToast]);

  const handleRemoveMarker = useCallback(
    (markerId: string) => {
      commitProject((prev) => ({
        ...prev,
        markers: removeMarker(prev.markers ?? [], markerId),
      }));
    },
    [commitProject]
  );

  const handleJumpMarker = useCallback(
    (direction: 'prev' | 'next') => {
      const targetTime = findAdjacentMarkerTime(projectMarkers, currentTime, direction);
      if (targetTime !== null) {
        setIsPlaying(false);
        setPlaybackRate(1);
        setCurrentTime(clamp(targetTime, 0, totalDuration));
      }
    },
    [projectMarkers, currentTime, totalDuration]
  );

  const handleSetInPoint = useCallback(() => {
    commitProject((prev) => ({
      ...prev,
      inOutRange: setInOutPoint(
        prev.inOutRange ?? { inTime: null, outTime: null },
        'in',
        currentTime
      ),
    }));
    showToast(`In @ ${currentTime.toFixed(2)}s`);
  }, [currentTime, commitProject, showToast]);

  const handleSetOutPoint = useCallback(() => {
    commitProject((prev) => ({
      ...prev,
      inOutRange: setInOutPoint(
        prev.inOutRange ?? { inTime: null, outTime: null },
        'out',
        currentTime
      ),
    }));
    showToast(`Out @ ${currentTime.toFixed(2)}s`);
  }, [currentTime, commitProject, showToast]);

  const handleClearInOut = useCallback(() => {
    commitProject((prev) => ({
      ...prev,
      inOutRange: setInOutPoint(
        prev.inOutRange ?? { inTime: null, outTime: null },
        'clear'
      ),
    }));
  }, [commitProject]);

  // Open or Apply Template (from Onboarding or Workstation Library)
  const handleApplyTemplate = useCallback(
    (tpl: TemplateDocument) => {
      setIsPlaying(false);
      setPlaybackRate(1);
      setAutomationDrawerOpen(false);
      const userUploads = project.media.filter((m) => m.isUserUploaded);
      const mergedMedia = [
        ...INITIAL_MEDIA_ASSETS.map((m) => ({ ...m })),
        ...userUploads.filter((u) => !INITIAL_MEDIA_ASSETS.some((b) => b.id === u.id)),
      ];
      const nextProject = instantiateTemplateToProject(
        tpl,
        mergedMedia,
        locale === 'id' ? tpl.nameId : tpl.nameEn
      );
      setHistory(createHistory(nextProject));
      setLastSavedSnapshot(nextProject);
      setSelectedClipId(nextProject.clips[0]?.id ?? null);
      setLeftTab('templates');
      setCurrentTime(0.8);
      setHasVisitedWorkspace(true);
      setShowOnboarding(false);
      recordRecentProject(nextProject);
      showToast(`${t.templateAppliedNotice}: ${locale === 'id' ? tpl.nameId : tpl.nameEn}`);
    },
    [project.media, locale, recordRecentProject, showToast, t.templateAppliedNotice]
  );

  const handleStartBlankProject = useCallback(
    (resolutionId: ResolutionPresetId = '4k-uhd', fps: 24 | 30 | 60 = 30) => {
      setIsPlaying(false);
      setPlaybackRate(1);
      setAutomationDrawerOpen(false);
      const blank = createBlankProject(locale, resolutionId, fps);
      setHistory(createHistory(blank));
      setLastSavedSnapshot(blank);
      setSelectedClipId(null);
      setLeftTab('media');
      setCurrentTime(0);
      setHasVisitedWorkspace(true);
      setShowOnboarding(false);
      recordRecentProject(blank);
    },
    [locale, recordRecentProject, setSelectedClipId]
  );

  const handleOpenRecentProject = useCallback(
    (entry: RecentProjectEntry) => {
      setAutomationDrawerOpen(false);
      const savedMatch = savedProjects.find((p) => p.id === entry.id);
      if (savedMatch) {
        setIsPlaying(false);
        setPlaybackRate(1);
        const synced = syncProjectLinkedClips(savedMatch, linkedProjectsMap);
        setHistory(createHistory(synced));
        setLastSavedSnapshot(synced);
        setSelectedClipIds(synced.clips[0] ? [synced.clips[0].id] : []);
        setLeftTab(synced.templateOriginId ? 'templates' : 'media');
        setCurrentTime(synced.id === DEMO_STAGE2_LIVELINK_ID ? 2.8 : 0.8);
        setHasVisitedWorkspace(true);
        setShowOnboarding(false);
        return;
      }
      const originTpl = templates.find((item) => item.id === entry.templateOriginId);
      if (originTpl) {
        const nextProject = instantiateTemplateToProject(
          originTpl,
          INITIAL_MEDIA_ASSETS,
          entry.name
        );
        setHistory(createHistory(nextProject));
        setLastSavedSnapshot(nextProject);
        setSelectedClipId(nextProject.clips[0]?.id ?? null);
        setLeftTab('templates');
        setCurrentTime(0.8);
      }
      setHasVisitedWorkspace(true);
      setShowOnboarding(false);
    },
    [savedProjects, linkedProjectsMap, templates, setSelectedClipId]
  );

  // Import local video / image / audio files into media bin (decoding real audio waveform peaks asynchronously)
  const registerLocalFileAsAsset = useCallback((file: File): MediaAsset => {
    const droppedKind = classifyDroppedFile(file.name, file.type);
    const isAudio = droppedKind === 'audio' || file.type.startsWith('audio/');
    const isVideo = !isAudio && file.type.startsWith('video/');
    const url = URL.createObjectURL(file);
    const assetId = `media_local_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;

    if (isAudio) {
      const audioAsset: MediaAsset = {
        id: assetId,
        name: file.name,
        kind: 'audio',
        url,
        width: 0,
        height: 0,
        duration: 10,
        fps: 0,
        codec: file.type ? file.type.replace('audio/', '').toUpperCase() : 'AUDIO',
        waveformPeaks: generateSyntheticWaveformPeaks('ambient-pad', 10, 96),
        isUserUploaded: true,
      };

      const engine = audioEngineRef.current;
      if (engine) {
        void engine.decodeLocalAudioFile(file, assetId).then((decoded) => {
          if (!decoded) return;
          setHistory((prev) =>
            replacePresent(prev, {
              ...prev.present,
              media: prev.present.media.map((m) =>
                m.id === assetId
                  ? {
                      ...m,
                      duration: decoded.duration,
                      waveformPeaks: decoded.waveformPeaks,
                    }
                  : m
              ),
            })
          );
        });
      }
      return audioAsset;
    }

    if (isVideo && typeof document !== 'undefined') {
      const probeVid = document.createElement('video');
      probeVid.muted = true;
      probeVid.playsInline = true;
      probeVid.preload = 'metadata';
      probeVid.src = url;
      probeVid.onloadedmetadata = () => {
        const dur =
          Number.isFinite(probeVid.duration) && probeVid.duration > 0.2
            ? roundPrecision(probeVid.duration, 2)
            : 6;
        const w = probeVid.videoWidth || 1920;
        const h = probeVid.videoHeight || 1080;
        const seekAt = Math.min(0.35, dur * 0.25);
        const finalizeProbe = (posterUrl?: string) => {
          setHistory((prev) =>
            replacePresent(prev, {
              ...prev.present,
              media: prev.present.media.map((m) =>
                m.id === assetId
                  ? {
                      ...m,
                      duration: dur,
                      width: w,
                      height: h,
                      ...(posterUrl ? { posterUrl } : {}),
                    }
                  : m
              ),
            })
          );
        };
        probeVid.onseeked = () => {
          try {
            const c = document.createElement('canvas');
            const thumbW = 320;
            const thumbH = Math.max(90, Math.round((thumbW * h) / Math.max(1, w)));
            c.width = thumbW;
            c.height = thumbH;
            const cctx = c.getContext('2d');
            if (cctx) {
              cctx.drawImage(probeVid, 0, 0, thumbW, thumbH);
              finalizeProbe(c.toDataURL('image/jpeg', 0.8));
              return;
            }
          } catch {
            // ignore poster capture error
          }
          finalizeProbe();
        };
        try {
          probeVid.currentTime = seekAt;
        } catch {
          finalizeProbe();
        }
      };
    }

    return {
      id: assetId,
      name: file.name,
      kind: isVideo ? 'video' : 'image',
      url,
      width: 3840,
      height: 2160,
      duration: 6,
      fps: 30,
      codec: isVideo ? 'Local Video' : 'Local Image',
      isUserUploaded: true,
    };
  }, []);

  const handleImportLocalMedia = useCallback(
    (files: FileList | File[]) => {
      const list = Array.from(files);
      const added = list.map((f) => registerLocalFileAsAsset(f));
      if (added.length > 0) {
        commitProject((prev) => ({ ...prev, media: [...added, ...prev.media] }));
        showToast(`+${added.length} media`);
      }
    },
    [registerLocalFileAsAsset, commitProject, showToast]
  );

  const handleReplaceSlotWithLocalFile = useCallback(
    (clipId: string, file: File) => {
      const asset = registerLocalFileAsAsset(file);
      commitProject((prev) => ({
        ...prev,
        media: [asset, ...prev.media],
        clips: replaceSlotMedia(prev.clips, clipId, asset.id, asset.name),
      }));
      showToast(`${asset.name} → slot`);
    },
    [registerLocalFileAsAsset, commitProject, showToast]
  );

  const handleReplaceClipMedia = useCallback(
    (clipId: string, mediaId: string, mediaName: string) => {
      commitProject((prev) => ({
        ...prev,
        clips: replaceSlotMedia(prev.clips, clipId, mediaId, mediaName),
      }));
    },
    [commitProject]
  );

  const handleDropMediaOnClip = useCallback(
    (clipId: string, mediaId: string) => {
      const asset = project.media.find((m) => m.id === mediaId);
      if (!asset) return;
      handleReplaceClipMedia(clipId, asset.id, asset.name);
      showToast(`${asset.name} → slot`);
    },
    [project.media, handleReplaceClipMedia, showToast]
  );

  const handleAddMediaToTimeline = useCallback(
    (asset: MediaAsset, customStart?: number, explicitTrackId?: string) => {
      if (asset.kind === 'audio') {
        const hasAudioTracks = project.tracks.some((tr) => tr.type === 'audio');
        const prefersVoiceTrack =
          asset.audioSynthPreset === 'narration-warm' ||
          /narasi|voice|vocal|dialog|mic|speech/i.test(asset.name);
        const targetTrackId = explicitTrackId ?? (prefersVoiceTrack ? 'track-a1' : 'track-a2');
        const endOfTrack = project.clips
          .filter((c) => c.trackId === targetTrackId)
          .reduce((acc, c) => Math.max(acc, c.startTime + c.duration), 0);

        const newAudioClip: Clip = {
          id: `clip_aud_${Date.now()}`,
          trackId: targetTrackId,
          type: 'audio',
          name: asset.name,
          mediaId: asset.id,
          startTime:
            customStart !== undefined
              ? roundPrecision(customStart, 2)
              : roundPrecision(endOfTrack, 2),
          duration: clamp(roundPrecision(asset.duration, 2), 1, 20),
          trimIn: 0,
          speed: 1,
          transform: { ...DEFAULT_TRANSFORM },
          transitionIn: 'none',
          transitionInDuration: 0,
          transitionOut: 'none',
          transitionOutDuration: 0,
          transitionEasing: 'linear',
          audio: {
            ...DEFAULT_AUDIO_CONFIG,
            volume: targetTrackId === 'track-a1' ? 100 : 70,
            fadeIn: targetTrackId === 'track-a1' ? 0.15 : 0.8,
            fadeOut: targetTrackId === 'track-a1' ? 0.2 : 1.2,
            ducking: targetTrackId === 'track-a1' ? 0 : 35,
          },
          activePluginIds: [],
        };

        commitProject((prev) => ({
          ...prev,
          tracks: hasAudioTracks
            ? prev.tracks
            : [
                ...prev.tracks,
                ...DEFAULT_TRACKS.filter((tr) => tr.type === 'audio'),
              ],
          clips: [...prev.clips, newAudioClip],
        }));
        setSelectedClipId(newAudioClip.id);
        return;
      }

      const trackId = explicitTrackId ?? 'track-v1';
      const endOfTrack = project.clips
        .filter((c) => c.trackId === trackId)
        .reduce((acc, c) => Math.max(acc, c.startTime + c.duration), 0);

      const newClip: Clip = {
        id: `clip_vid_${Date.now()}`,
        trackId,
        type: 'video',
        name: asset.name,
        mediaId: asset.id,
        startTime:
          customStart !== undefined
            ? roundPrecision(customStart, 2)
            : roundPrecision(endOfTrack, 2),
        duration: 4.0,
        trimIn: 0,
        speed: 1,
        transform: { ...DEFAULT_TRANSFORM },
        transitionIn: 'cross-dissolve',
        transitionInDuration: 0.4,
        transitionOut: 'none',
        transitionOutDuration: 0,
        transitionEasing: 'ease-in-out',
        activePluginIds: [],
      };
      commitProject((prev) => ({ ...prev, clips: [...prev.clips, newClip] }));
      setSelectedClipId(newClip.id);
    },
    [project.clips, project.tracks, commitProject]
  );

  const handleDropMediaOnTrack = useCallback(
    (mediaId: string, startTime: number, trackId: string) => {
      const asset = project.media.find((m) => m.id === mediaId);
      if (!asset) return;
      handleAddMediaToTimeline(asset, startTime, trackId);
    },
    [project.media, handleAddMediaToTimeline]
  );

  const handleDropAudioOnTrack = useCallback(
    (mediaId: string, startTime: number, trackId: string) => {
      const asset = project.media.find((m) => m.id === mediaId && m.kind === 'audio');
      if (!asset) return;
      handleAddMediaToTimeline(asset, startTime, trackId);
      showToast(`${asset.name} → ${trackId.toUpperCase()}`);
    },
    [project.media, handleAddMediaToTimeline, showToast]
  );

  const handleDropAudioOnClip = useCallback(
    (clipId: string, mediaId: string) => {
      const asset = project.media.find((m) => m.id === mediaId && m.kind === 'audio');
      if (!asset) return;
      handleReplaceClipMedia(clipId, asset.id, asset.name);
      showToast(`${asset.name} → audio`);
    },
    [project.media, handleReplaceClipMedia, showToast]
  );

  const handleDropLocalFilesOnTrack = useCallback(
    (files: FileList, startTime: number, trackId: string) => {
      const first = files.item(0);
      if (!first) return;
      const asset = registerLocalFileAsAsset(first);
      const isAudioAsset = asset.kind === 'audio';
      const targetTrack = project.tracks.find((tr) => tr.id === trackId);
      const resolvedTrackId = isAudioAsset
        ? targetTrack?.type === 'audio'
          ? trackId
          : 'track-a1'
        : targetTrack?.type === 'video'
          ? trackId
          : 'track-v1';

      const newClip: Clip = isAudioAsset
        ? {
            id: `clip_aud_${Date.now()}`,
            trackId: resolvedTrackId,
            type: 'audio',
            name: asset.name,
            mediaId: asset.id,
            startTime: roundPrecision(startTime, 2),
            duration: clamp(roundPrecision(asset.duration, 2), 1, 20),
            trimIn: 0,
            speed: 1,
            transform: { ...DEFAULT_TRANSFORM },
            transitionIn: 'none',
            transitionInDuration: 0,
            transitionOut: 'none',
            transitionOutDuration: 0,
            transitionEasing: 'linear',
            audio: {
              ...DEFAULT_AUDIO_CONFIG,
              ducking: resolvedTrackId === 'track-a1' ? 0 : 35,
            },
            activePluginIds: [],
          }
        : {
            id: `clip_vid_${Date.now()}`,
            trackId: resolvedTrackId,
            type: 'video',
            name: asset.name,
            mediaId: asset.id,
            startTime: roundPrecision(startTime, 2),
            duration: 4.5,
            trimIn: 0,
            speed: 1,
            transform: { ...DEFAULT_TRANSFORM },
            transitionIn: 'cross-dissolve',
            transitionInDuration: 0.35,
            transitionOut: 'none',
            transitionOutDuration: 0,
            transitionEasing: 'ease-in-out',
            activePluginIds: [],
          };
      commitProject((prev) => ({
        ...prev,
        media: [asset, ...prev.media],
        clips: [...prev.clips, newClip],
      }));
      setSelectedClipId(newClip.id);
      showToast(`${asset.name} → ${resolvedTrackId.toUpperCase()}`);
    },
    [project.tracks, registerLocalFileAsAsset, commitProject, showToast]
  );

  const handleDropMediaOnMonitor = useCallback(
    (mediaId: string) => {
      const asset = project.media.find((m) => m.id === mediaId);
      if (!asset) return;
      const targetClip =
        selectedClip?.type === 'video'
          ? selectedClip
          : project.clips.find(
              (c) =>
                c.type === 'video' &&
                currentTime >= c.startTime &&
                currentTime <= c.startTime + c.duration
            );
      if (targetClip) {
        handleReplaceClipMedia(targetClip.id, asset.id, asset.name);
        showToast(`${asset.name} → ${targetClip.name}`);
      } else {
        handleAddMediaToTimeline(asset, currentTime, 'track-v1');
      }
    },
    [project.media, project.clips, selectedClip, currentTime, handleReplaceClipMedia, handleAddMediaToTimeline, showToast]
  );

  // Text presets — place cleanly without overlapping an existing clip on the same lane
  const handleAddTextPreset = useCallback(
    (preset: TextPresetDefinition, explicitStart?: number, explicitTrackId?: string) => {
      const preferredTrack =
        explicitTrackId ??
        (preset.category === 'subtitle' || preset.category === 'lower-third'
          ? 'track-t1'
          : 'track-t2');
      const alternateTrack = preferredTrack === 'track-t1' ? 'track-t2' : 'track-t1';

      const desiredStart = roundPrecision(explicitStart ?? currentTime, 2);
      const desiredEnd = desiredStart + preset.defaultDuration;
      const overlapsTrack = (trackId: string, start: number, end: number) =>
        project.clips.some(
          (c) =>
            c.trackId === trackId &&
            start < c.startTime + c.duration - 0.05 &&
            end > c.startTime + 0.05
        );

      let targetTrack = preferredTrack;
      let startTime = desiredStart;

      if (!explicitTrackId && overlapsTrack(preferredTrack, desiredStart, desiredEnd)) {
        if (!overlapsTrack(alternateTrack, desiredStart, desiredEnd)) {
          targetTrack = alternateTrack;
        } else {
          const laneEnd = project.clips
            .filter((c) => c.trackId === preferredTrack)
            .reduce((acc, c) => Math.max(acc, c.startTime + c.duration), 0);
          startTime = roundPrecision(laneEnd + 0.1, 2);
        }
      }

      const newClip: Clip = {
        id: `clip_txt_${Date.now()}`,
        trackId: targetTrack,
        type: 'text',
        name: locale === 'id' ? preset.nameId : preset.nameEn,
        startTime,
        duration: preset.defaultDuration,
        trimIn: 0,
        speed: 1,
        transform: { ...preset.defaultTransform },
        transitionIn: 'cross-dissolve',
        transitionInDuration: 0.35,
        transitionOut: 'cross-dissolve',
        transitionOutDuration: 0.3,
        transitionEasing: 'cubic-out',
        text: { ...preset.config },
        activePluginIds: [],
      };
      commitProject((prev) => ({ ...prev, clips: [...prev.clips, newClip] }));
      setSelectedClipId(newClip.id);
    },
    [currentTime, locale, project.clips, commitProject]
  );

  const handleDropTextPresetOnTrack = useCallback(
    (presetId: string, startTime: number, trackId: string) => {
      const preset = TEXT_PRESETS.find((p) => p.id === presetId);
      if (!preset) return;
      handleAddTextPreset(preset, startTime, trackId);
      showToast(`${locale === 'id' ? preset.nameId : preset.nameEn} → ${trackId.toUpperCase()}`);
    },
    [handleAddTextPreset, locale, showToast]
  );

  const handleApplyTextPresetToSelected = useCallback(
    (preset: TextPresetDefinition) => {
      if (!selectedClip || selectedClip.type !== 'text') return;
      commitProject((prev) => ({
        ...prev,
        clips: prev.clips.map((c) =>
          c.id === selectedClip.id
            ? {
                ...c,
                name: locale === 'id' ? preset.nameId : preset.nameEn,
                transform: { ...preset.defaultTransform },
                text: {
                  ...preset.config,
                  content: c.text?.content || preset.config.content,
                  subContent: c.text?.subContent ?? preset.config.subContent,
                },
              }
            : c
        ),
      }));
    },
    [selectedClip, commitProject, locale]
  );

  // Subtitle .srt / .vtt Import & Export
  const handleImportSubtitleFile = useCallback(
    async (file: File) => {
      try {
        const text = await file.text();
        const cues = parseSubtitleFile(text);
        if (cues.length === 0) {
          showToast(
            locale === 'id'
              ? 'Tidak ada cue subtitle valid dalam berkas.'
              : 'No valid subtitle cues found in file.'
          );
          return;
        }
        const existingTextTrack =
          project.tracks.find((tr) => tr.type === 'text' && tr.code === 'T1') ??
          project.tracks.find((tr) => tr.type === 'text');
        const subtitlePreset =
          TEXT_PRESETS.find((p) => p.id === 'sub-cinema-bar') ?? TEXT_PRESETS[0];

        let targetTrackId = existingTextTrack?.id;
        let tracksWithAddedText: ProjectDocument['tracks'] | null = null;
        if (!targetTrackId) {
          const added = addDynamicTrack(project.tracks, 'text');
          tracksWithAddedText = added.tracks;
          targetTrackId = added.newTrack.id;
        }

        const createdClips = subtitleCuesToTextClips(cues, targetTrackId, subtitlePreset);
        commitProject((prev) => ({
          ...prev,
          tracks: tracksWithAddedText ?? prev.tracks,
          clips: [...prev.clips, ...createdClips],
        }));
        if (createdClips.length > 0) {
          setSelectedClipId(createdClips[0].id);
          setCurrentTime(roundPrecision(createdClips[0].startTime + 0.05, 3));
        }
        showToast(
          locale === 'id'
            ? `+${cues.length} subtitle diimpor (${file.name})`
            : `+${cues.length} subtitles imported (${file.name})`
        );
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Invalid subtitle file');
      }
    },
    [project.tracks, commitProject, locale, showToast]
  );

  const handleExportSrt = useCallback(() => {
    const content = serializeClipsToSrt(project.clips);
    if (!content.trim()) {
      showToast(
        locale === 'id' ? 'Belum ada klip teks untuk diekspor.' : 'No text clips to export.'
      );
      return;
    }
    const slug = project.name.toLowerCase().replace(/[^a-z0-9]+/g, '_') || 'rustcut_subtitles';
    downloadTextFile(`${slug}.srt`, content, 'text/plain;charset=utf-8');
    showToast(`${slug}.srt saved`);
  }, [project.clips, project.name, locale, showToast]);

  const handleExportVtt = useCallback(() => {
    const content = serializeClipsToVtt(project.clips);
    if (content.trim() === 'WEBVTT') {
      showToast(
        locale === 'id' ? 'Belum ada klip teks untuk diekspor.' : 'No text clips to export.'
      );
      return;
    }
    const slug = project.name.toLowerCase().replace(/[^a-z0-9]+/g, '_') || 'rustcut_subtitles';
    downloadTextFile(`${slug}.vtt`, content, 'text/vtt;charset=utf-8');
    showToast(`${slug}.vtt saved`);
  }, [project.clips, project.name, locale, showToast]);

  // Transitions
  const handleApplyTransitionToClip = useCallback(
    (clipId: string, side: 'in' | 'out', transition: TransitionType) => {
      commitProject((prev) => ({
        ...prev,
        clips: prev.clips.map((c) => {
          if (c.id !== clipId || c.type === 'audio') return c;
          return side === 'in'
            ? {
                ...c,
                transitionIn: transition,
                transitionInDuration:
                  transition === 'none' ? 0 : Math.max(0.45, c.transitionInDuration),
              }
            : {
                ...c,
                transitionOut: transition,
                transitionOutDuration:
                  transition === 'none' ? 0 : Math.max(0.45, c.transitionOutDuration),
              };
        }),
      }));
      setSelectedClipId(clipId);
    },
    [commitProject]
  );

  const handleApplyTransition = useCallback(
    (side: 'in' | 'out', transition: TransitionType) => {
      if (!selectedClipId) return;
      handleApplyTransitionToClip(selectedClipId, side, transition);
    },
    [selectedClipId, handleApplyTransitionToClip]
  );

  // Dedicated Color Grading & LUT Layer
  const handleAddColorLayer = useCallback(() => {
    const existingColorTrack = project.tracks.find((tr) => tr.type === 'color');
    const colorTrackId = existingColorTrack?.id ?? 'c1';
    const newColorClip: Clip = {
      id: `clip_color_${Date.now()}`,
      trackId: colorTrackId,
      type: 'color',
      name: 'Color Grade & LUT Layer',
      startTime: roundPrecision(currentTime, 2),
      duration: 4.5,
      trimIn: 0,
      speed: 1,
      transform: { ...DEFAULT_TRANSFORM },
      transitionIn: 'cross-dissolve',
      transitionInDuration: 0.25,
      transitionOut: 'cross-dissolve',
      transitionOutDuration: 0.25,
      transitionEasing: 'linear',
      colorGrade: { ...DEFAULT_COLOR_GRADE },
      activePluginIds: [],
    };
    commitProject((prev) => {
      if (prev.tracks.some((tr) => tr.type === 'color')) {
        return { ...prev, clips: [...prev.clips, newColorClip] };
      }
      const { tracks: nextTracks, newTrack } = addDynamicTrack(prev.tracks, 'color');
      return {
        ...prev,
        tracks: nextTracks,
        clips: [...prev.clips, { ...newColorClip, trackId: newTrack.id }],
      };
    });
    setSelectedClipId(newColorClip.id);
  }, [currentTime, project.tracks, commitProject, setSelectedClipId]);

  const handleApplyLutPresetToColorLayer = useCallback(
    (lutId: string) => {
      const targetColor =
        selectedClip?.type === 'color' ? selectedClip : colorClips[0] ?? null;

      if (!targetColor) {
        const newColorClip: Clip = {
          id: `clip_color_${Date.now()}`,
          trackId: 'track-c1',
          type: 'color',
          name: `LUT · ${lutId}`,
          startTime: 0,
          duration: totalDuration,
          trimIn: 0,
          speed: 1,
          transform: { ...DEFAULT_TRANSFORM },
          transitionIn: 'none',
          transitionInDuration: 0,
          transitionOut: 'none',
          transitionOutDuration: 0,
          transitionEasing: 'linear',
          colorGrade: { ...DEFAULT_COLOR_GRADE, lutId },
          activePluginIds: [],
        };
        commitProject((prev) => ({ ...prev, clips: [...prev.clips, newColorClip] }));
        setSelectedClipId(newColorClip.id);
        return;
      }

      commitProject((prev) => ({
        ...prev,
        clips: prev.clips.map((c) =>
          c.id === targetColor.id
            ? {
                ...c,
                name: `LUT · ${lutId}`,
                colorGrade: { ...(c.colorGrade ?? DEFAULT_COLOR_GRADE), lutId },
              }
            : c
        ),
      }));
      setSelectedClipId(targetColor.id);
    },
    [selectedClip, colorClips, totalDuration, commitProject]
  );

  const handleImportCubeLut = useCallback(
    async (file: File) => {
      try {
        const text = await file.text();
        const parsed = parseCubeLut(text, file.name.replace(/\.cube$/i, ''));
        const targetColor =
          selectedClip?.type === 'color' ? selectedClip : colorClips[0] ?? null;

        if (targetColor) {
          commitProject((prev) => ({
            ...prev,
            clips: prev.clips.map((c) =>
              c.id === targetColor.id
                ? {
                    ...c,
                    name: `LUT · ${parsed.title}`,
                    colorGrade: {
                      ...(c.colorGrade ?? DEFAULT_COLOR_GRADE),
                      lutId: 'custom',
                      customLutName: parsed.title,
                      customLut: parsed,
                      lutIntensity: 85,
                    },
                  }
                : c
            ),
          }));
          setSelectedClipId(targetColor.id);
        }
        showToast(`${t.lutLoadedNotice}: ${parsed.title}`);
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Invalid .cube file');
      }
    },
    [selectedClip, colorClips, commitProject, showToast, t.lutLoadedNotice]
  );

  // Nested / Linked Projects (Live Link two-stage workflow)
  const handleSaveCurrentProjectToLibrary = useCallback(() => {
    setSavedProjects((prev) => {
      const next = upsertProjectInLibrary(prev, project);
      saveProjectsToStorage(next);
      return next;
    });
    recordRecentProject(project);
    showToast(`${t.nestedSavedToast}: ${project.name}`);
  }, [project, recordRecentProject, showToast, t.nestedSavedToast]);

  const handleAddNestedProjectToTimeline = useCallback(
    (subProjectId: string, explicitStart?: number, explicitTrackId?: string) => {
      const subProject = linkedProjectsMap.get(subProjectId);
      if (!subProject) return;

      if (wouldCreateProjectCycle(project.id, subProject.id, linkedProjectsMap)) {
        showToast(t.nestedCycleBlocked);
        return;
      }

      const defaultVideoTrack =
        project.tracks.find((tr) => tr.type === 'video' && tr.id === 'track-v1' && !tr.locked) ??
        project.tracks.find((tr) => tr.type === 'video' && !tr.locked) ??
        project.tracks.find((tr) => tr.type === 'video');
      const targetTrackId = explicitTrackId ?? defaultVideoTrack?.id ?? 'track-v1';

      const desiredStart =
        explicitStart !== undefined
          ? Math.max(0, roundPrecision(explicitStart, 2))
          : roundPrecision(
              project.clips
                .filter((c) => c.trackId === targetTrackId)
                .reduce((acc, c) => Math.max(acc, c.startTime + c.duration), 0),
              2
            );

      const newClip = createNestedProjectClip(subProject, targetTrackId, desiredStart, Date.now());
      commitProject((prev) => ({
        ...prev,
        clips: [...prev.clips, newClip],
      }));
      setSelectedClipId(newClip.id);
      setCurrentTime(roundPrecision(newClip.startTime + Math.min(0.5, newClip.duration / 2), 2));
      showToast(`${t.nestedAddedToast}: ${subProject.name}`);
    },
    [
      linkedProjectsMap,
      project.id,
      project.tracks,
      project.clips,
      commitProject,
      setSelectedClipId,
      showToast,
      t.nestedCycleBlocked,
      t.nestedAddedToast,
    ]
  );

  const handleDropNestedProjectOnTrack = useCallback(
    (linkedProjectId: string, startTime: number, trackId: string) => {
      handleAddNestedProjectToTimeline(linkedProjectId, startTime, trackId);
    },
    [handleAddNestedProjectToTimeline]
  );

  const handleImportRcprojAsNested = useCallback(
    async (file: File) => {
      try {
        const parsed = parseProjectFile(await file.text());
        const nextMap = new Map(linkedProjectsMap);
        nextMap.set(parsed.id, parsed);

        if (wouldCreateProjectCycle(project.id, parsed.id, nextMap)) {
          showToast(t.nestedCycleBlocked);
          return;
        }

        setSavedProjects((prev) => {
          const next = upsertProjectInLibrary(prev, parsed);
          saveProjectsToStorage(next);
          return next;
        });

        const defaultVideoTrack =
          project.tracks.find((tr) => tr.type === 'video' && tr.id === 'track-v1' && !tr.locked) ??
          project.tracks.find((tr) => tr.type === 'video' && !tr.locked) ??
          project.tracks.find((tr) => tr.type === 'video');
        const targetTrackId = defaultVideoTrack?.id ?? 'track-v1';
        const insertStart = roundPrecision(
          project.clips
            .filter((c) => c.trackId === targetTrackId)
            .reduce((acc, c) => Math.max(acc, c.startTime + c.duration), 0),
          2
        );

        const newClip = createNestedProjectClip(parsed, targetTrackId, insertStart, Date.now());
        commitProject((prev) => ({
          ...prev,
          clips: [...prev.clips, newClip],
        }));
        setSelectedClipId(newClip.id);
        setCurrentTime(roundPrecision(newClip.startTime + Math.min(0.5, newClip.duration / 2), 2));
        showToast(`${t.nestedAddedToast}: ${parsed.name}`);
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Invalid .rcproj file');
      }
    },
    [
      linkedProjectsMap,
      project.id,
      project.tracks,
      project.clips,
      commitProject,
      setSelectedClipId,
      showToast,
      t.nestedCycleBlocked,
      t.nestedAddedToast,
    ]
  );

  const handleOpenSavedProject = useCallback(
    (projectId: string) => {
      const target = savedProjects.find((p) => p.id === projectId);
      if (!target) return;
      setIsPlaying(false);
      setPlaybackRate(1);
      setAutomationDrawerOpen(false);
      const synced = syncProjectLinkedClips(target, linkedProjectsMap);
      setHistory(createHistory(synced));
      setLastSavedSnapshot(synced);
      setSelectedClipIds(synced.clips[0] ? [synced.clips[0].id] : []);
      setLeftTab(synced.templateOriginId ? 'templates' : 'media');
      setCurrentTime(synced.id === DEMO_STAGE2_LIVELINK_ID ? 2.8 : 0.8);
      setHasVisitedWorkspace(true);
      setShowOnboarding(false);
      recordRecentProject(synced);
      showToast(`${synced.name}`);
    },
    [savedProjects, linkedProjectsMap, recordRecentProject, showToast]
  );

  const handleSyncLinkedClipDuration = useCallback(
    (clipId: string) => {
      commitProject((prev) => syncProjectLinkedClips(prev, linkedProjectsMap, clipId));
      showToast(t.nestedSyncedToast);
    },
    [commitProject, linkedProjectsMap, showToast, t.nestedSyncedToast]
  );

  // Separate .rcproj and .rctpl file import/export
  const handleDownloadProjectFile = useCallback(() => {
    const slug = project.name.toLowerCase().replace(/[^a-z0-9]+/g, '_') || 'rustcut_project';
    downloadTextFile(`${slug}.rcproj`, serializeProjectFile(project));
    setLastSavedSnapshot(project);
    recordRecentProject(project);
    showToast(`${slug}.rcproj saved`);
  }, [project, recordRecentProject, showToast]);

  const handleDownloadTemplateFile = useCallback(
    (tplName: string) => {
      const tpl = convertProjectToTemplate(project, {
        nameId: tplName,
        nameEn: tplName,
        descriptionId: 'Template kustom yang disimpan dari timeline RustCut.',
        descriptionEn: 'Custom reusable template exported from RustCut timeline.',
        category: 'cinematic',
      });
      setTemplates((prev) => [tpl, ...prev]);
      const slug = tplName.toLowerCase().replace(/[^a-z0-9]+/g, '_') || 'rustcut_template';
      downloadTextFile(`${slug}.rctpl`, serializeTemplateFile(tpl));
      showToast(`${slug}.rctpl saved`);
    },
    [project, showToast]
  );

  const handleImportTemplateFile = useCallback(
    async (file: File) => {
      try {
        const tpl = parseTemplateFile(await file.text());
        setTemplates((prev) => [tpl, ...prev.filter((item) => item.id !== tpl.id)]);
        handleApplyTemplate(tpl);
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Invalid .rctpl file');
      }
    },
    [handleApplyTemplate, showToast]
  );

  const handleImportProjectFile = useCallback(
    async (file: File) => {
      try {
        const parsed = parseProjectFile(await file.text());
        setAutomationDrawerOpen(false);
        setHistory(createHistory(parsed));
        setLastSavedSnapshot(parsed);
        setSelectedClipId(parsed.clips[0]?.id ?? null);
        setLeftTab(parsed.templateOriginId ? 'templates' : 'media');
        setCurrentTime(0);
        setHasVisitedWorkspace(true);
        setShowOnboarding(false);
        recordRecentProject(parsed);
        showToast(`Opened ${parsed.name} (.rcproj)`);
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Invalid .rcproj file');
      }
    },
    [recordRecentProject, setSelectedClipId, showToast]
  );

  // Third-party .rcplug plugins
  const handleTogglePluginEnabled = useCallback((pluginId: string) => {
    setPlugins((prev) =>
      prev.map((p) => (p.id === pluginId ? { ...p, enabled: !p.enabled } : p))
    );
  }, []);

  const handleAttachPluginToClip = useCallback(
    (clipId: string, pluginId: string, toggle = false) => {
      commitProject((prev) => ({
        ...prev,
        clips: prev.clips.map((c) => {
          if (c.id !== clipId || c.type === 'audio') return c;
          const exists = c.activePluginIds.includes(pluginId);
          if (exists && !toggle) return c;
          return {
            ...c,
            activePluginIds: exists
              ? c.activePluginIds.filter((id) => id !== pluginId)
              : [...c.activePluginIds, pluginId],
          };
        }),
      }));
      setSelectedClipId(clipId);
    },
    [commitProject]
  );

  const handleTogglePluginOnSelectedClip = useCallback(
    (pluginId: string) => {
      if (!selectedClipId) return;
      handleAttachPluginToClip(selectedClipId, pluginId, true);
    },
    [selectedClipId, handleAttachPluginToClip]
  );

  const handleImportPluginFile = useCallback(
    async (file: File) => {
      try {
        const parsed = validateAndParsePluginFile(await file.text());
        setPlugins((prev) => [parsed, ...prev.filter((p) => p.id !== parsed.id)]);
        showToast(`Plugin installed: ${parsed.name}`);
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Invalid .rcplug file');
      }
    },
    [showToast]
  );

  const handleDownloadPlugin = useCallback((plugin: RcPlugin) => {
    const slug = plugin.name.toLowerCase().replace(/[^a-z0-9]+/g, '_') || plugin.id;
    downloadTextFile(`${slug}.rcplug`, JSON.stringify(plugin, null, 2));
  }, []);

  const handleCreateCustomPlugin = useCallback(
    (plugin: RcPlugin) => {
      setPlugins((prev) => [plugin, ...prev]);
      handleDownloadPlugin(plugin);
      if (selectedClipId && plugin.category !== 'transition') {
        handleAttachPluginToClip(selectedClipId, plugin.id, false);
      }
      showToast(`Installed & exported ${plugin.name}.rcplug`);
    },
    [handleDownloadPlugin, selectedClipId, handleAttachPluginToClip, showToast]
  );

  // Global OS File Drag-and-Drop (supports .rcproj, .rctpl, .cube, .rcplug, video/image)
  const handleGlobalFilesDrop = useCallback(
    async (files: FileList) => {
      const mediaFiles: File[] = [];
      for (let i = 0; i < files.length; i++) {
        const file = files.item(i);
        if (!file) continue;
        const kind = classifyDroppedFile(file.name, file.type);
        if (kind === 'project') {
          await handleImportProjectFile(file);
        } else if (kind === 'template') {
          await handleImportTemplateFile(file);
        } else if (kind === 'lut') {
          await handleImportCubeLut(file);
        } else if (kind === 'plugin') {
          await handleImportPluginFile(file);
        } else if (kind === 'subtitle') {
          await handleImportSubtitleFile(file);
        } else if (kind === 'media' || kind === 'audio') {
          mediaFiles.push(file);
        }
      }
      if (mediaFiles.length > 0) {
        handleImportLocalMedia(mediaFiles);
        if (!showOnboarding) setLeftTab('media');
      }
    },
    [
      handleImportProjectFile,
      handleImportTemplateFile,
      handleImportCubeLut,
      handleImportPluginFile,
      handleImportSubtitleFile,
      handleImportLocalMedia,
      showOnboarding,
    ]
  );

  useEffect(() => {
    const onDragEnter = (e: DragEvent) => {
      if (!e.dataTransfer || !Array.from(e.dataTransfer.types).includes('Files')) return;
      e.preventDefault();
      dragDepthRef.current += 1;
      setGlobalFileDragActive(true);
    };
    const onDragOver = (e: DragEvent) => {
      if (!e.dataTransfer || !Array.from(e.dataTransfer.types).includes('Files')) return;
      e.preventDefault();
    };
    const onDragLeave = (e: DragEvent) => {
      if (!e.dataTransfer || !Array.from(e.dataTransfer.types).includes('Files')) return;
      dragDepthRef.current = Math.max(0, dragDepthRef.current - 1);
      if (dragDepthRef.current === 0) setGlobalFileDragActive(false);
    };
    const onDrop = (e: DragEvent) => {
      dragDepthRef.current = 0;
      setGlobalFileDragActive(false);
      if (e.defaultPrevented) return;
      if (e.dataTransfer?.files && e.dataTransfer.files.length > 0) {
        e.preventDefault();
        void handleGlobalFilesDrop(e.dataTransfer.files);
      }
    };

    window.addEventListener('dragenter', onDragEnter);
    window.addEventListener('dragover', onDragOver);
    window.addEventListener('dragleave', onDragLeave);
    window.addEventListener('drop', onDrop);
    return () => {
      window.removeEventListener('dragenter', onDragEnter);
      window.removeEventListener('dragover', onDragOver);
      window.removeEventListener('dragleave', onDragLeave);
      window.removeEventListener('drop', onDrop);
    };
  }, [handleGlobalFilesDrop]);

  // Complete NLE Keyboard Shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const mod = e.ctrlKey || e.metaKey;
      const keyLower = e.key.toLowerCase();

      if (e.key === 'Escape') {
        if (templateGalleryModalOpen) {
          setTemplateGalleryModalOpen(false);
          return;
        }
        if (shortcutsModalOpen) {
          setShortcutsModalOpen(false);
          return;
        }
        if (settingsModalOpen) {
          setSettingsModalOpen(false);
          return;
        }
        if (exportModalOpen) {
          setExportModalOpen(false);
          return;
        }
        if (pluginModalOpen) {
          setPluginModalOpen(false);
          return;
        }
        if (agentSchemaModalOpen) {
          setAgentSchemaModalOpen(false);
          return;
        }
        if (automationDrawerOpen) {
          setAutomationDrawerOpen(false);
          return;
        }
        if (!showOnboarding) setSelectedClipId(null);
        return;
      }

      if (mod && e.key === ',') {
        e.preventDefault();
        setSettingsModalOpen((v) => !v);
        return;
      }

      if (e.key === 'F1') {
        e.preventDefault();
        setShortcutsModalOpen((v) => !v);
        return;
      }

      const target = e.target as HTMLElement | null;
      const isEditingInput =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT');

      if (isEditingInput) return;

      if (e.key === '?' || (e.code === 'Slash' && e.shiftKey)) {
        e.preventDefault();
        setShortcutsModalOpen((v) => !v);
        return;
      }

      if (showOnboarding) return;

      // Modifier shortcuts
      if (mod) {
        if (keyLower === 'z') {
          e.preventDefault();
          if (e.shiftKey) handleRedo();
          else handleUndo();
          return;
        }
        if (keyLower === 'y') {
          e.preventDefault();
          handleRedo();
          return;
        }
        if (keyLower === 's') {
          e.preventDefault();
          handleDownloadProjectFile();
          return;
        }
        if (keyLower === 'e') {
          e.preventDefault();
          if (exportModalOpen) setExportModalOpen(false);
          else openExportModal('video');
          return;
        }
        if (keyLower === 'd') {
          e.preventDefault();
          handleDuplicateSelected();
          return;
        }
        if (keyLower === 'c') {
          e.preventDefault();
          handleCopySelected();
          return;
        }
        if (keyLower === 'v') {
          e.preventDefault();
          handlePasteAtPlayhead();
          return;
        }
        if (keyLower === 'a' && e.shiftKey) {
          e.preventDefault();
          setAutomationDrawerOpen((v) => !v);
          return;
        }
        if (keyLower === 'a') {
          e.preventDefault();
          const lockedSet = new Set(project.tracks.filter((tr) => tr.locked).map((tr) => tr.id));
          setSelectedClipIds(
            project.clips.filter((c) => !lockedSet.has(c.trackId)).map((c) => c.id)
          );
          return;
        }
      }

      // J / K / L pro shuttle transport
      if (!mod && !e.altKey && (keyLower === 'j' || keyLower === 'k' || keyLower === 'l')) {
        e.preventDefault();
        const curRate = isPlaying ? playbackRate : 0;
        const nextRate = computeNextShuttleRate(curRate, keyLower);
        if (nextRate === 0) {
          setIsPlaying(false);
          setPlaybackRate(1);
        } else {
          setPlaybackRate(nextRate);
          setIsPlaying(true);
        }
        return;
      }

      // Alt + Left / Right: Nudge all selected clips start time in lockstep by 1 frame (Shift = 10 frames)
      if (e.altKey && (e.key === 'ArrowLeft' || e.key === 'ArrowRight') && selectedClipIds.length > 0) {
        e.preventDefault();
        const frames = (e.key === 'ArrowRight' ? 1 : -1) * (e.shiftKey ? 10 : 1);
        const deltaSec = frames / project.settings.fps;
        commitProject((prev) => {
          const lockedSet = new Set(prev.tracks.filter((tr) => tr.locked).map((tr) => tr.id));
          return {
            ...prev,
            clips: moveClipsByDelta(prev.clips, selectedClipIds, deltaSec, lockedSet),
          };
        });
        return;
      }

      // Alt + X: Clear In/Out range
      if (e.altKey && !mod && keyLower === 'x') {
        e.preventDefault();
        handleClearInOut();
        return;
      }

      // Alt + M / Shift + M: Jump to previous / next marker
      if (!mod && keyLower === 'm' && (e.altKey || e.shiftKey)) {
        e.preventDefault();
        handleJumpMarker(e.altKey ? 'prev' : 'next');
        return;
      }

      // Playback & Frame Stepping
      if (e.code === 'Space') {
        e.preventDefault();
        const willPlay = !isPlaying;
        setPlaybackRate(1);
        if (
          willPlay &&
          projectInOutRange.inTime !== null &&
          projectInOutRange.outTime !== null &&
          (currentTime < projectInOutRange.inTime - 0.02 ||
            currentTime >= projectInOutRange.outTime - 0.02)
        ) {
          setCurrentTime(projectInOutRange.inTime);
        }
        setIsPlaying(willPlay);
      } else if (e.key === ',' || e.key === 'ArrowLeft') {
        e.preventDefault();
        setIsPlaying(false);
        const delta = e.shiftKey ? -10 : -1;
        setCurrentTime((cur) => clamp(stepFrame(cur, project.settings.fps, delta), 0, totalDuration));
      } else if (e.key === '.' || e.key === 'ArrowRight') {
        e.preventDefault();
        setIsPlaying(false);
        const delta = e.shiftKey ? 10 : 1;
        setCurrentTime((cur) => clamp(stepFrame(cur, project.settings.fps, delta), 0, totalDuration));
      } else if (e.key === 'Home') {
        e.preventDefault();
        setIsPlaying(false);
        setCurrentTime((cur) =>
          projectInOutRange.inTime !== null && cur > projectInOutRange.inTime + 0.05
            ? projectInOutRange.inTime
            : 0
        );
      } else if (e.key === 'End') {
        e.preventDefault();
        setIsPlaying(false);
        setCurrentTime((cur) =>
          projectInOutRange.outTime !== null && cur < projectInOutRange.outTime - 0.05
            ? projectInOutRange.outTime
            : totalDuration
        );
      } else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
        // Select previous / next clip sorted by timeline start
        e.preventDefault();
        const sorted = [...project.clips].sort((a, b) => a.startTime - b.startTime);
        if (sorted.length === 0) return;
        const idx = sorted.findIndex((c) => c.id === selectedClipId);
        const nextIdx =
          idx === -1
            ? 0
            : e.key === 'ArrowDown'
              ? (idx + 1) % sorted.length
              : (idx - 1 + sorted.length) % sorted.length;
        setSelectedClipId(sorted[nextIdx].id);
      } else if (e.key === '[') {
        setLeftCollapsed((v) => !v);
      } else if (e.key === ']') {
        setRightCollapsed((v) => !v);
      } else if (e.key === '\\') {
        setTimelineCollapsed((v) => !v);
      } else if ((keyLower === 's' || keyLower === 'c') && !mod && !e.altKey) {
        handleSplitSelected();
      } else if (keyLower === 'n' && !mod) {
        handleUpdateSettings({ snapEnabled: !project.settings.snapEnabled });
      } else if (keyLower === 'g' && !mod) {
        handleUpdateSettings({ showSafeGuides: !project.settings.showSafeGuides });
      } else if (keyLower === 'd' && e.shiftKey && !mod) {
        setLutSplitEnabled((v) => !v);
      } else if (keyLower === 'm' && !mod && !e.altKey && !e.shiftKey) {
        e.preventDefault();
        handleAddMarker();
      } else if (keyLower === 'i' && !mod && !e.altKey) {
        e.preventDefault();
        handleSetInPoint();
      } else if (keyLower === 'o' && !mod && !e.altKey) {
        e.preventDefault();
        handleSetOutPoint();
      } else if (keyLower === 'r' && e.shiftKey && !mod && selectedClipId) {
        e.preventDefault();
        handleResetClipTransform(selectedClipId);
      } else if (e.key === '+' || e.key === '=') {
        setTimelineZoomPps((z) => Math.min(220, z + 16));
      } else if (e.key === '-') {
        setTimelineZoomPps((z) => Math.max(36, z - 16));
      } else if (e.key === '0') {
        setTimelineZoomPps(74);
      } else if (e.key >= '1' && e.key <= '6' && !mod && !e.altKey) {
        const idx = Number.parseInt(e.key, 10) - 1;
        if (TAB_ORDER[idx]) {
          setLeftCollapsed(false);
          setLeftTab(TAB_ORDER[idx]);
        }
      } else if (e.key === 'Delete' || e.key === 'Backspace') {
        e.preventDefault();
        if (e.shiftKey) handleRippleDeleteSelected();
        else handleDeleteSelected();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    showOnboarding,
    templateGalleryModalOpen,
    shortcutsModalOpen,
    settingsModalOpen,
    exportModalOpen,
    openExportModal,
    pluginModalOpen,
    automationDrawerOpen,
    agentSchemaModalOpen,
    isPlaying,
    playbackRate,
    currentTime,
    project.settings.fps,
    project.settings.snapEnabled,
    project.settings.showSafeGuides,
    project.clips,
    project.tracks,
    projectInOutRange,
    selectedClipId,
    selectedClipIds,
    totalDuration,
    commitProject,
    setSelectedClipId,
    handleUndo,
    handleRedo,
    handleDownloadProjectFile,
    handleDuplicateSelected,
    handleCopySelected,
    handlePasteAtPlayhead,
    handleSplitSelected,
    handleDeleteSelected,
    handleRippleDeleteSelected,
    handleAddMarker,
    handleJumpMarker,
    handleSetInPoint,
    handleSetOutPoint,
    handleClearInOut,
    handleResetClipTransform,
    handleUpdateSettings,
  ]);

  // Export PNG Frame & WebM Video
  const handleExportFramePng = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const dataUrl = canvas.toDataURL('image/png');
    const a = document.createElement('a');
    a.href = dataUrl;
    a.download = `${project.name.replace(/\s+/g, '_')}_frame.png`;
    a.click();
  }, [project.name]);

  const handleRenderWebmVideo = useCallback(
    async (onProgress: (pct: number) => void, options: RenderVideoOptions) => {
      const renderCanvas = document.createElement('canvas');
      const dims = getPreviewCanvasDimensions(resolutionSpec, 'full');
      renderCanvas.width = dims.width;
      renderCanvas.height = dims.height;
      const ctx = renderCanvas.getContext('2d', { willReadFrequently: true });
      if (!ctx) throw new Error('Canvas context unavailable');

      setIsPlaying(false);
      const videoStream = renderCanvas.captureStream(project.settings.fps);
      const audioEngine = audioEngineRef.current;
      const audioStream = audioEngine
        ? await audioEngine.prepareRenderAudioStream(project, linkedProjectsMap)
        : null;

      const combinedStream = new MediaStream([
        ...videoStream.getVideoTracks(),
        ...(audioStream ? audioStream.getAudioTracks() : []),
      ]);

      const preferredMimes = [
        'video/webm;codecs=vp9,opus',
        'video/webm;codecs=vp8,opus',
        'video/webm;codecs=vp9',
        'video/webm',
      ];
      const mimeType =
        preferredMimes.find((m) => MediaRecorder.isTypeSupported(m)) ?? 'video/webm';

      const recorder = new MediaRecorder(combinedStream, {
        mimeType,
        videoBitsPerSecond: options.videoBitsPerSecond,
      });

      const chunks: BlobPart[] = [];
      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunks.push(ev.data);
      };

      const done = new Promise<void>((resolve) => {
        recorder.onstop = () => {
          const blob = new Blob(chunks, { type: 'video/webm' });
          const url = URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = url;
          a.download = `${project.name.replace(/\s+/g, '_')}_master.webm`;
          a.click();
          URL.revokeObjectURL(url);
          resolve();
        };
      });

      recorder.start();
      const fps = Math.min(30, project.settings.fps);
      const stepSec = 1 / fps;
      const renderStart = clamp(options.startTime, 0, totalDuration);
      const renderEnd = clamp(options.endTime, renderStart + 0.1, totalDuration);
      const renderSpan = Math.max(0.1, renderEnd - renderStart);

      const syncVideosAtTime = async (targetTime: number) => {
        const seeks: Promise<void>[] = [];
        const walk = (
          doc: ProjectDocument,
          docTime: number,
          visited: Set<string>,
          depth: number
        ) => {
          const { videoClips } = evaluateActiveClipsAtTime(doc.tracks, doc.clips, docTime);
          for (const clip of videoClips) {
            const localTime = Math.max(0, docTime - clip.startTime);
            if (clip.linkedProjectId && depth < MAX_NEST_DEPTH) {
              const sub = resolveLinkedProject(clip, linkedProjectsMap);
              if (sub && !visited.has(sub.id)) {
                const subDur = Math.max(0.2, getProjectContentDuration(sub.clips));
                const subTime = clamp(clip.trimIn + localTime * clip.speed, 0, subDur);
                const nextVisited = new Set(visited);
                nextVisited.add(sub.id);
                walk(sub, subTime, nextVisited, depth + 1);
              }
            } else if (clip.mediaId) {
              const asset = doc.media.find((m) => m.id === clip.mediaId);
              if (asset?.kind === 'video') {
                const vid = mediaCacheRef.current.videos.get(asset.id);
                if (vid && vid.readyState >= 1) {
                  const vDur =
                    Number.isFinite(vid.duration) && vid.duration > 0.2
                      ? vid.duration
                      : Math.max(0.5, asset.duration);
                  const tv = (clip.trimIn + localTime * clip.speed) % vDur;
                  if (Math.abs(vid.currentTime - tv) > 0.04) {
                    seeks.push(
                      new Promise<void>((resolve) => {
                        let settled = false;
                        const finish = () => {
                          if (settled) return;
                          settled = true;
                          resolve();
                        };
                        vid.addEventListener('seeked', finish, { once: true });
                        window.setTimeout(finish, 80);
                        try {
                          vid.currentTime = tv;
                        } catch {
                          finish();
                        }
                      })
                    );
                  }
                }
              }
            }
          }
        };
        walk(project, targetTime, new Set([project.id]), 0);
        if (seeks.length > 0) await Promise.all(seeks);
      };

      try {
        for (let tSec = renderStart; tSec <= renderEnd; tSec += stepSec) {
          await syncVideosAtTime(tSec);
          renderFrameToCanvas(
            ctx,
            dims.width,
            dims.height,
            project,
            tSec,
            mediaCacheRef.current,
            plugins,
            true,
            null,
            linkedProjectsMap
          );
          audioEngine?.syncPlayback(
            project,
            tSec,
            true,
            1,
            masterVolume,
            masterMuted,
            linkedProjectsMap
          );
          onProgress(clamp(((tSec - renderStart) / renderSpan) * 100, 0, 99));
          await new Promise((r) => window.setTimeout(r, Math.round(1000 / fps)));
        }
      } finally {
        audioEngine?.stopAll();
      }

      onProgress(100);
      recorder.stop();
      await done;
    },
    [
      project,
      linkedProjectsMap,
      plugins,
      resolutionSpec,
      totalDuration,
      masterVolume,
      masterMuted,
    ]
  );

  // ── Agent-Native Bridge (Deterministic Command Dispatch, Audit, Auto-Fix, Schema, WebMCP, postMessage RPC) ──
  const [agentSessionLog, setAgentSessionLog] = useState<AgentSessionLogEntry[]>([]);
  const agentBridgeRef = useRef<RustCutAgentBridge | null>(null);
  const agentDispatchSourceRef = useRef<
    (
      commands: AgentCommand[],
      source?: AgentSessionLogEntry['source']
    ) => ReturnType<RustCutAgentBridge['dispatch']>
  >(() => {
    throw new Error('Agent bridge not initialized.');
  });

  const timelineDigest = useMemo(
    () => buildTimelineDigest(project, linkedProjectsMap),
    [project, linkedProjectsMap]
  );

  const projectAuditReport = useMemo(
    () => validateProjectDocument(project, linkedProjectsMap),
    [project, linkedProjectsMap]
  );

  const handleAgentDryRun = useCallback(
    (commands: AgentCommand[]) => {
      const res = executeAgentBatch(project, commands, {
        dryRun: true,
        linkedProjectsMap,
      });
      const { nextProject: _omit, ...publicResult } = res;
      return publicResult;
    },
    [project, linkedProjectsMap]
  );

  const handleAgentDispatch = useCallback(
    (commands: AgentCommand[], source: AgentSessionLogEntry['source'] = 'ui') => {
      const res = executeAgentBatch(project, commands, {
        dryRun: false,
        linkedProjectsMap,
      });
      if (res.ok && res.appliedCount > 0) {
        commitProject(() => res.nextProject);
        const lastAddedClip = res.diff.addedClips[res.diff.addedClips.length - 1];
        if (lastAddedClip) {
          const found = res.nextProject.clips.find((c) => c.id === lastAddedClip.id);
          if (found) {
            setSelectedClipId(found.id);
            setCurrentTime(roundPrecision(found.startTime + 0.05, 3));
          }
        }
        showToast(`${t.agentAppliedToast} (${res.appliedCount})`);
      }

      const parts: string[] = [];
      if (res.diff.addedClips.length > 0) parts.push(`+${res.diff.addedClips.length} clip`);
      if (res.diff.updatedClips.length > 0) parts.push(`~${res.diff.updatedClips.length} upd`);
      if (res.diff.removedClips.length > 0) parts.push(`-${res.diff.removedClips.length} del`);
      if (res.diff.addedMarkers.length > 0) parts.push(`+${res.diff.addedMarkers.length} mkr`);
      const summary = res.ok
        ? parts.length > 0
          ? parts.join(' · ')
          : commands.map((c) => c.type).slice(0, 2).join(', ') || 'no-op'
        : `ERR: ${res.issues[0]?.code ?? 'VALIDATION_FAILED'}`;

      const logEntry: AgentSessionLogEntry = {
        id: `alog_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        timestamp: new Date().toISOString(),
        source,
        commandCount: commands.length,
        ok: res.ok,
        summary,
      };
      setAgentSessionLog((prev) => [logEntry, ...prev].slice(0, 25));

      const { nextProject: _omit, ...publicResult } = res;
      return publicResult;
    },
    [project, linkedProjectsMap, commitProject, setSelectedClipId, showToast, t.agentAppliedToast]
  );

  const handleAgentAutoFixAll = useCallback(() => {
    const fixBatch = buildAutoFixBatch(projectAuditReport);
    if (fixBatch.length === 0) {
      return {
        ok: true,
        dryRun: false,
        appliedCount: 0,
        issues: [],
        diff: {
          addedClips: [],
          updatedClips: [],
          removedClips: [],
          addedMarkers: [],
          durationBefore: timelineDigest.project.contentDuration,
          durationAfter: timelineDigest.project.contentDuration,
        },
        createdIds: [],
      };
    }
    return handleAgentDispatch(fixBatch, 'autofix');
  }, [projectAuditReport, timelineDigest.project.contentDuration, handleAgentDispatch]);

  const handleDownloadProjectSchema = useCallback(() => {
    downloadTextFile(
      'rustcut-project.schema.json',
      JSON.stringify(getProjectJsonSchema(), null, 2)
    );
    showToast('rustcut-project.schema.json');
  }, [showToast]);

  const handleAgentCaptureFrame = useCallback(
    (time: number, options?: { maxWidth?: number }): AgentCapturedFrame | null => {
      if (typeof document === 'undefined') return null;
      const maxWidth = clamp(Math.round(options?.maxWidth ?? 640), 160, 1920);
      const aspect = resolutionSpec.width / Math.max(1, resolutionSpec.height);
      const width = maxWidth;
      const height = Math.max(90, Math.round(width / aspect));
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      if (!ctx) return null;

      const cleanTime = clamp(roundPrecision(time, 3), 0, Math.max(0.1, totalDuration));
      renderFrameToCanvas(
        ctx,
        width,
        height,
        project,
        cleanTime,
        mediaCacheRef.current,
        plugins,
        true,
        null,
        linkedProjectsMap
      );
      return {
        time: cleanTime,
        width,
        height,
        dataUrl: canvas.toDataURL('image/png'),
      };
    },
    [project, linkedProjectsMap, plugins, resolutionSpec, totalDuration]
  );

  const handleAgentCaptureContactSheet = useCallback(
    (times: number[], options?: { maxWidth?: number }): AgentCapturedFrame[] => {
      const frames: AgentCapturedFrame[] = [];
      for (const ts of times.slice(0, 12)) {
        const frame = handleAgentCaptureFrame(ts, { maxWidth: options?.maxWidth ?? 480 });
        if (frame) frames.push(frame);
      }
      return frames;
    },
    [handleAgentCaptureFrame]
  );

  useEffect(() => {
    agentDispatchSourceRef.current = handleAgentDispatch;
    const bridge: RustCutAgentBridge = {
      version: '1.1.0',
      getManifest: () => getAgentToolManifest(),
      getProjectSchema: () => getProjectJsonSchema(),
      getDigest: () => buildTimelineDigest(project, linkedProjectsMap),
      auditProject: () => validateProjectDocument(project, linkedProjectsMap),
      getProject: () => JSON.parse(JSON.stringify(project)) as ProjectDocument,
      listLibraryProjects: () => timelineDigest.availableLinkedProjects,
      dryRun: (commands) => handleAgentDryRun(commands),
      dispatch: (commands) => handleAgentDispatch(commands, 'window-api'),
      autoFixAll: () => handleAgentAutoFixAll(),
      getSessionLog: () => [...agentSessionLog],
      undo: () => {
        if (!canUndo) return false;
        handleUndo();
        return true;
      },
      redo: () => {
        if (!canRedo) return false;
        handleRedo();
        return true;
      },
      seek: (time) => {
        const clean = clamp(roundPrecision(time, 3), 0, Math.max(0.1, totalDuration));
        setCurrentTime(clean);
        return clean;
      },
      captureFrame: (time, options) => handleAgentCaptureFrame(time, options),
      captureContactSheet: (times, options) => handleAgentCaptureContactSheet(times, options),
    };
    agentBridgeRef.current = bridge;
    window.__RUSTCUT_AGENT__ = bridge;
    return () => {
      delete window.__RUSTCUT_AGENT__;
    };
  }, [
    project,
    linkedProjectsMap,
    timelineDigest,
    agentSessionLog,
    canUndo,
    canRedo,
    totalDuration,
    handleAgentDryRun,
    handleAgentDispatch,
    handleAgentAutoFixAll,
    handleUndo,
    handleRedo,
    handleAgentCaptureFrame,
    handleAgentCaptureContactSheet,
  ]);

  useEffect(() => {
    const detachPostMessage = attachAgentPostMessageBridge(
      () => {
        if (!agentBridgeRef.current) {
          throw new Error('RustCut agent bridge is not ready.');
        }
        return agentBridgeRef.current;
      },
      (commands) => agentDispatchSourceRef.current(commands, 'postMessage')
    );
    const webMcp = registerWebMcpTools(() => {
      if (!agentBridgeRef.current) {
        throw new Error('RustCut agent bridge is not ready.');
      }
      return agentBridgeRef.current;
    });
    return () => {
      detachPostMessage();
      webMcp.cleanup();
    };
  }, []);

  const demoProjectEntries = useMemo<DemoProjectEntry[]>(() => {
    const curatedOrder: Array<{
      id: string;
      labelId: string;
      labelEn: string;
      tagId: string;
      tagEn: string;
    }> = [
      {
        id: DEMO_STAGE2_LIVELINK_ID,
        labelId: 'Kompilasi Live Link',
        labelEn: 'Live Link Compilation',
        tagId: 'Proyek Tertaut',
        tagEn: 'Linked Project',
      },
      {
        id: SEED_STAGE1_PROJECT_ID,
        labelId: 'Rekaman Utama (A-Roll)',
        labelEn: 'Main Footage (A-Roll)',
        tagId: 'Proyek Sumber',
        tagEn: 'Source Project',
      },
      {
        id: DEMO_AUDIT_WORKSHOP_ID,
        labelId: 'Latihan Audit Timeline',
        labelEn: 'Timeline Audit Sandbox',
        tagId: 'Perbaikan Otomatis',
        tagEn: 'Auto-Fix Demo',
      },
    ];
    const entries: DemoProjectEntry[] = [];
    for (const item of curatedOrder) {
      const found = savedProjects.find((p) => p.id === item.id);
      if (!found) continue;
      const dur = getTimelineDuration(found.clips).toFixed(1);
      const resTag = found.settings.resolutionId.startsWith('4k')
        ? '4K'
        : found.settings.resolutionId.startsWith('8k')
          ? '8K'
          : '1080p';
      entries.push({
        id: found.id,
        name: locale === 'id' ? item.labelId : item.labelEn,
        meta: `${locale === 'id' ? item.tagId : item.tagEn} · ${dur}s · ${resTag}`,
      });
    }
    return entries;
  }, [savedProjects, locale]);

  return (
    <>
      {showOnboarding ? (
        <OnboardingScreen
          templates={templates}
          demoProjects={demoProjectEntries}
          recentProjects={recentProjects}
          activeProjectName={hasVisitedWorkspace ? project.name : undefined}
          activeProjectHasUnsavedChanges={hasVisitedWorkspace && hasUnsavedChanges}
          onResumeActiveProject={
            hasVisitedWorkspace ? () => setShowOnboarding(false) : undefined
          }
          locale={locale}
          t={t}
          onStartFromTemplate={handleApplyTemplate}
          onStartBlankProject={handleStartBlankProject}
          onOpenDemoProject={handleOpenSavedProject}
          onOpenRecentProject={handleOpenRecentProject}
          onImportProjectFile={handleImportProjectFile}
          onImportTemplateFile={handleImportTemplateFile}
          onOpenSettings={() => setSettingsModalOpen(true)}
        />
      ) : (
        <div className="h-screen w-screen flex flex-col overflow-hidden bg-[#F2F2F2] dark:bg-[#121212] text-[#1A1A1A] dark:text-[#E2E2E2]">
          <TopBar
            projectName={project.name}
            hasUnsavedChanges={hasUnsavedChanges}
            onProjectNameChange={(name) =>
              updateProjectContinuous((prev) => ({ ...prev, name }))
            }
            canUndo={canUndo}
            canRedo={canRedo}
            onUndo={handleUndo}
            onRedo={handleRedo}
            leftCollapsed={leftCollapsed}
            onToggleLeft={() => setLeftCollapsed((v) => !v)}
            rightCollapsed={rightCollapsed}
            onToggleRight={() => {
              if (automationDrawerOpen) {
                setAutomationDrawerOpen(false);
                setRightCollapsed(false);
              } else {
                setRightCollapsed((v) => !v);
              }
            }}
            timelineCollapsed={timelineCollapsed}
            onToggleTimeline={() => setTimelineCollapsed((v) => !v)}
            onGoHome={() => {
              setIsPlaying(false);
              setHasVisitedWorkspace(true);
              recordRecentProject(project);
              setShowOnboarding(true);
            }}
            onNewBlankProject={() => handleStartBlankProject()}
            onOpenProjectFile={handleImportProjectFile}
            onOpenTemplateGallery={() => setTemplateGalleryModalOpen(true)}
            onSaveProject={handleDownloadProjectFile}
            onSaveTemplate={() => openExportModal('files')}
            onOpenSettings={() => setSettingsModalOpen(true)}
            onOpenShortcuts={() => setShortcutsModalOpen(true)}
            automationDrawerOpen={automationDrawerOpen}
            onToggleAutomationDrawer={() => setAutomationDrawerOpen((v) => !v)}
            onOpenSchemaModal={() => setAgentSchemaModalOpen(true)}
            auditErrorCount={projectAuditReport.errorCount}
            auditWarningCount={projectAuditReport.warningCount}
            onOpenExportModal={openExportModal}
            t={t}
          />

          {/* Main Workstation Row with Draggable Desktop Resize Splitters */}
          <main className="flex-1 min-h-0 flex overflow-hidden">
            {!leftCollapsed && (
              <>
                <LeftLibraryPanel
                  widthPx={leftWidth}
                  activeTab={leftTab}
                  onTabChange={setLeftTab}
                  locale={locale}
                  t={t}
                  templates={templates}
                  activeTemplateId={project.templateOriginId}
                  onOpenTemplateGallery={() => setTemplateGalleryModalOpen(true)}
                  onSaveAsTemplate={() => openExportModal('files')}
                  onImportTemplateFile={handleImportTemplateFile}
                  media={project.media}
                  onImportLocalMedia={handleImportLocalMedia}
                  onAddMediaToTimeline={(asset) => handleAddMediaToTimeline(asset)}
                  videoSlotClips={videoSlotClips}
                  textSlotClips={textSlotClips}
                  selectedClip={selectedClip}
                  onSelectSlotClip={(clipId, startTime) => {
                    setIsPlaying(false);
                    setSelectedClipId(clipId);
                    const targetClip = project.clips.find((c) => c.id === clipId);
                    const safeOffset = targetClip
                      ? Math.min(
                          Math.max((targetClip.transitionInDuration ?? 0) + 0.15, 0.25),
                          Math.max(0, targetClip.duration * 0.45),
                        )
                      : 0;
                    setCurrentTime(Math.round((startTime + safeOffset) * 100) / 100);
                  }}
                  onReplaceClipMedia={handleReplaceClipMedia}
                  onReplaceSlotWithLocalFile={handleReplaceSlotWithLocalFile}
                  onUpdateTextSlot={(clipId, patch) =>
                    handleUpdateClip(clipId, (c) =>
                      c.text ? { ...c, text: { ...c.text, ...patch } } : c
                    )
                  }
                  onAddTextPreset={(preset) => handleAddTextPreset(preset)}
                  onApplyTextPresetToSelected={handleApplyTextPresetToSelected}
                  onImportSubtitleFile={handleImportSubtitleFile}
                  onExportSrt={handleExportSrt}
                  onExportVtt={handleExportVtt}
                  onApplyTransition={handleApplyTransition}
                  colorClips={colorClips}
                  onSelectClip={(id) => setSelectedClipId(id)}
                  onAddColorLayer={handleAddColorLayer}
                  onApplyLutPresetToColorLayer={handleApplyLutPresetToColorLayer}
                  onImportCubeLut={handleImportCubeLut}
                  plugins={plugins}
                  onTogglePluginEnabled={handleTogglePluginEnabled}
                  onTogglePluginOnSelectedClip={handleTogglePluginOnSelectedClip}
                  onImportPluginFile={handleImportPluginFile}
                  onDownloadPlugin={handleDownloadPlugin}
                  onOpenPluginBuilder={() => setPluginModalOpen(true)}
                  currentProjectId={project.id}
                  savedProjects={savedProjects}
                  linkedProjectsMap={linkedProjectsMap}
                  onSaveCurrentProjectToLibrary={() => {
                    handleSaveCurrentProjectToLibrary();
                    setLastSavedSnapshot(project);
                  }}
                  onAddNestedProjectToTimeline={(projId) => handleAddNestedProjectToTimeline(projId)}
                  onImportRcprojAsNested={handleImportRcprojAsNested}
                />
                <div
                  role="separator"
                  aria-orientation="vertical"
                  aria-label="Resize library panel"
                  onPointerDown={(e) => startSplitterDrag(e, 'left')}
                  className="w-1 shrink-0 bg-[#D4D4D4] dark:bg-[#242424] hover:bg-[#E59A3C] transition-colors cursor-col-resize"
                />
              </>
            )}

            <PreviewMonitor
              project={project}
              linkedProjects={linkedProjectsMap}
              plugins={plugins}
              selectedClip={selectedClip}
              currentTime={currentTime}
              totalDuration={totalDuration}
              isPlaying={isPlaying}
              playbackRate={playbackRate}
              lutSplitEnabled={lutSplitEnabled}
              onToggleLutSplit={() => setLutSplitEnabled((v) => !v)}
              onTogglePlay={() => {
                setPlaybackRate(1);
                setIsPlaying((p) => !p);
              }}
              onSeek={(sec) => {
                setIsPlaying(false);
                setPlaybackRate(1);
                setCurrentTime(clamp(sec, 0, totalDuration));
              }}
              onStepFrame={(delta) => {
                setIsPlaying(false);
                setPlaybackRate(1);
                setCurrentTime((cur) =>
                  clamp(stepFrame(cur, project.settings.fps, delta), 0, totalDuration)
                );
              }}
              onChangePreviewQuality={(q: PreviewQuality) =>
                handleUpdateSettings({ previewQuality: q })
              }
              onToggleSafeGuides={() =>
                handleUpdateSettings({ showSafeGuides: !project.settings.showSafeGuides })
              }
              onUpdateClipTransform={handleUpdateClipTransform}
              onDropMediaOnMonitor={handleDropMediaOnMonitor}
              onDropLutOnMonitor={(lutId) => {
                handleApplyLutPresetToColorLayer(lutId);
                showToast(`LUT · ${lutId}`);
              }}
              onHistogramChange={setHistogram}
              stereoMeter={stereoMeter}
              masterVolume={masterVolume}
              onMasterVolumeChange={(vol) => {
                setMasterVolume(clamp(roundPrecision(vol, 2), 0, 1.5));
                if (vol > 0 && masterMuted) {
                  setMasterMuted(false);
                }
              }}
              masterMuted={masterMuted}
              onToggleMasterMute={() => setMasterMuted((m) => !m)}
              canvasRef={canvasRef}
              mediaCacheRef={mediaCacheRef}
              t={t}
            />

            {automationDrawerOpen ? (
              <AuditAutomationDrawer
                onClose={() => setAutomationDrawerOpen(false)}
                onOpenSchemaModal={() => setAgentSchemaModalOpen(true)}
                locale={locale}
                t={t}
                project={project}
                linkedProjectsMap={linkedProjectsMap}
                digest={timelineDigest}
                auditReport={projectAuditReport}
                canUndo={canUndo}
                onDryRunCommands={handleAgentDryRun}
                onDispatchCommands={(cmds) => handleAgentDispatch(cmds, 'ui')}
                onAutoFixAll={handleAgentAutoFixAll}
                onRunSingleFix={(cmd) => handleAgentDispatch([cmd], 'autofix')}
                onUndo={handleUndo}
                onCaptureContactSheet={(times) =>
                  handleAgentCaptureContactSheet(times, { maxWidth: 420 })
                }
                onSeek={(time) => {
                  setCurrentTime(clamp(roundPrecision(time, 3), 0, Math.max(0.1, totalDuration)));
                }}
                onCopySuccess={() => showToast(t.agentCopiedToast)}
              />
            ) : (
              !rightCollapsed && (
                <>
                  <div
                    role="separator"
                    aria-orientation="vertical"
                    aria-label="Resize inspector panel"
                    onPointerDown={(e) => startSplitterDrag(e, 'right')}
                    className="w-1 shrink-0 bg-[#D4D4D4] dark:bg-[#242424] hover:bg-[#E59A3C] transition-colors cursor-col-resize"
                  />
                  <PrecisionInspector
                    widthPx={rightWidth}
                    project={project}
                    totalDuration={totalDuration}
                    selectedClip={selectedClip}
                    currentTime={currentTime}
                    media={project.media}
                    plugins={plugins}
                    linkedProjects={linkedProjectsMap}
                    histogram={histogram}
                    locale={locale}
                    t={t}
                    onSeek={(sec) => {
                      setIsPlaying(false);
                      setPlaybackRate(1);
                      setCurrentTime(clamp(sec, 0, totalDuration));
                    }}
                    onUpdateClip={handleUpdateClip}
                    onReplaceClipWithLocalFile={handleReplaceSlotWithLocalFile}
                    onImportCubeLut={handleImportCubeLut}
                    onOpenSettings={() => setSettingsModalOpen(true)}
                    onSyncLinkedClipDuration={handleSyncLinkedClipDuration}
                    onTogglePluginOnSelectedClip={handleTogglePluginOnSelectedClip}
                  />
                </>
              )
            )}
          </main>

          {/* Horizontal Timeline Resize Splitter */}
          {!timelineCollapsed && (
            <div
              role="separator"
              aria-orientation="horizontal"
              aria-label="Resize timeline panel"
              onPointerDown={(e) => startSplitterDrag(e, 'timeline')}
              className="h-1 shrink-0 bg-[#D4D4D4] dark:bg-[#242424] hover:bg-[#E59A3C] transition-colors cursor-row-resize"
            />
          )}

          {/* Collapsible Multi-Layer Timeline */}
          <TimelinePanel
            heightPx={timelineHeight}
            pixelsPerSecond={timelineZoomPps}
            onZoomChange={setTimelineZoomPps}
            fps={project.settings.fps}
            tracks={project.tracks}
            clips={project.clips}
            media={project.media}
            selectedClipIds={selectedClipIds}
            markers={projectMarkers}
            inOutRange={projectInOutRange}
            hasClipboard={clipboardClips.length > 0}
            currentTime={currentTime}
            totalDuration={totalDuration}
            snapEnabled={project.settings.snapEnabled}
            collapsed={timelineCollapsed}
            locale={locale}
            t={t}
            onSelectClips={setSelectedClipIds}
            onSeek={(sec) => {
              setIsPlaying(false);
              setPlaybackRate(1);
              setCurrentTime(sec);
            }}
            onSplitSelected={handleSplitSelected}
            onDuplicateSelected={handleDuplicateSelected}
            onDeleteSelected={handleDeleteSelected}
            onRippleDeleteSelected={handleRippleDeleteSelected}
            onCopySelected={handleCopySelected}
            onPasteAtPlayhead={handlePasteAtPlayhead}
            onResetClipTransform={handleResetClipTransform}
            onToggleSnap={() =>
              handleUpdateSettings({ snapEnabled: !project.settings.snapEnabled })
            }
            onToggleCollapse={() => setTimelineCollapsed((v) => !v)}
            onToggleTrackVisible={(trackId) =>
              commitProject((prev) => ({
                ...prev,
                tracks: prev.tracks.map((tr) =>
                  tr.id === trackId ? { ...tr, visible: !tr.visible } : tr
                ),
              }))
            }
            onToggleTrackLock={(trackId) =>
              commitProject((prev) => ({
                ...prev,
                tracks: prev.tracks.map((tr) =>
                  tr.id === trackId ? { ...tr, locked: !tr.locked } : tr
                ),
              }))
            }
            onToggleTrackMute={(trackId) =>
              commitProject((prev) => ({
                ...prev,
                tracks: prev.tracks.map((tr) =>
                  tr.id === trackId ? { ...tr, muted: !tr.muted } : tr
                ),
              }))
            }
            onToggleTrackSolo={(trackId) =>
              commitProject((prev) => ({
                ...prev,
                tracks: prev.tracks.map((tr) =>
                  tr.id === trackId ? { ...tr, solo: !tr.solo } : tr
                ),
              }))
            }
            onAddTrack={handleAddTrack}
            onRemoveTrack={handleRemoveTrack}
            onAddMarker={handleAddMarker}
            onRemoveMarker={handleRemoveMarker}
            onSetInPoint={handleSetInPoint}
            onSetOutPoint={handleSetOutPoint}
            onClearInOut={handleClearInOut}
            onMoveOrResizeClip={(clipId, startTime, duration, targetTrackId) =>
              handleUpdateClip(clipId, (c) => ({
                ...c,
                startTime,
                duration,
                trackId: targetTrackId ?? c.trackId,
              }))
            }
            onBatchSetClipStartTimes={handleBatchSetClipStartTimes}
            onDropMediaOnClip={handleDropMediaOnClip}
            onDropMediaOnTrack={handleDropMediaOnTrack}
            onDropAudioOnClip={handleDropAudioOnClip}
            onDropAudioOnTrack={handleDropAudioOnTrack}
            onDropLocalFilesOnClip={handleReplaceSlotWithLocalFile}
            onDropLocalFilesOnTrack={handleDropLocalFilesOnTrack}
            onDropTextPresetOnTrack={handleDropTextPresetOnTrack}
            onDropTransitionOnClip={(clipId, side, transition) => {
              handleApplyTransitionToClip(clipId, side, transition);
              showToast(`${side === 'in' ? 'In' : 'Out'}: ${transition}`);
            }}
            onDropLutOnTrack={(lutId) => {
              handleApplyLutPresetToColorLayer(lutId);
              showToast(`LUT · ${lutId}`);
            }}
            onDropPluginOnClip={(clipId, pluginId) => {
              handleAttachPluginToClip(clipId, pluginId, false);
              const found = plugins.find((p) => p.id === pluginId);
              if (found) showToast(`${found.name} → clip`);
            }}
            onAddColorLayer={handleAddColorLayer}
            onDropNestedProjectOnTrack={handleDropNestedProjectOnTrack}
          />

          <ExportModal
            open={exportModalOpen}
            initialTab={exportModalInitialTab}
            onClose={() => setExportModalOpen(false)}
            project={project}
            totalDuration={totalDuration}
            inOutRange={projectInOutRange}
            onDownloadProjectFile={handleDownloadProjectFile}
            onDownloadTemplateFile={handleDownloadTemplateFile}
            onExportSrt={handleExportSrt}
            onExportVtt={handleExportVtt}
            onExportFramePng={handleExportFramePng}
            onRenderWebmVideo={handleRenderWebmVideo}
            t={t}
          />

          <PluginBuilderModal
            open={pluginModalOpen}
            onClose={() => setPluginModalOpen(false)}
            onCreatePlugin={handleCreateCustomPlugin}
            t={t}
          />

          <TemplateGalleryModal
            open={templateGalleryModalOpen}
            templates={templates}
            activeTemplateId={project.templateOriginId}
            hasExistingClips={project.clips.length > 0}
            locale={locale}
            t={t}
            onClose={() => setTemplateGalleryModalOpen(false)}
            onApplyTemplate={handleApplyTemplate}
            onImportTemplateFile={handleImportTemplateFile}
          />
        </div>
      )}

      {/* Global Settings Dialog */}
      <SettingsModal
        open={settingsModalOpen}
        onClose={() => setSettingsModalOpen(false)}
        locale={locale}
        onChangeLocale={setLocale}
        theme={theme}
        onChangeTheme={setTheme}
        settings={project.settings}
        onUpdateSettings={handleUpdateSettings}
        onOpenSchemaModal={() => setAgentSchemaModalOpen(true)}
        onOpenAutomationDrawer={() => setAutomationDrawerOpen(true)}
        onDownloadSchema={handleDownloadProjectSchema}
        t={t}
      />

      {/* Keyboard Shortcuts, Scroll & Drag-and-Drop Reference Dialog (? / F1) */}
      <ShortcutsModal
        open={shortcutsModalOpen}
        onClose={() => setShortcutsModalOpen(false)}
        locale={locale}
        t={t}
      />

      {/* Secondary Technical Modal: MCP Manifest, JSON Schema & Agent Session Log */}
      <AgentSchemaModal
        open={agentSchemaModalOpen}
        onClose={() => setAgentSchemaModalOpen(false)}
        t={t}
        sessionLog={agentSessionLog}
        onDownloadSchema={handleDownloadProjectSchema}
        onCopySuccess={() => showToast(t.agentCopiedToast)}
      />

      {/* Global OS File Drag-and-Drop Overlay */}
      {globalFileDragActive && (
        <div
          aria-live="polite"
          className="fixed inset-0 z-50 pointer-events-none flex items-center justify-center bg-black/55 backdrop-blur-[1px] p-6"
        >
          <div className="px-8 py-6 rounded border-2 border-dashed border-[#E59A3C] bg-[#161616]/95 text-center space-y-2 shadow-2xl max-w-md">
            <Upload className="w-7 h-7 text-[#E59A3C] mx-auto" />
            <div className="text-sm font-semibold text-[#F0F0F0]">{t.dropOverlayTitle}</div>
            <div className="text-xs text-[#9E9E9E]">{t.dropOverlayHint}</div>
          </div>
        </div>
      )}

      {/* Quiet Toast Feedback (top-center so it never overlaps timeline clips) */}
      {toastMessage && (
        <div
          role="status"
          aria-live="polite"
          data-testid="toast-notification"
          className="fixed top-[84px] left-1/2 -translate-x-1/2 z-50 pointer-events-none px-3.5 py-1.5 rounded text-xs font-medium bg-[#1C1C1C]/95 text-[#F0F0F0] border border-[#343434] shadow-xl backdrop-blur-xs"
        >
          {toastMessage}
        </div>
      )}
    </>
  );
}
