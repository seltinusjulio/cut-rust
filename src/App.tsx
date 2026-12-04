import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Upload } from 'lucide-react';
import type {
  Clip,
  RcPlugin,
  LeftPanelTab,
  Locale,
  MediaAsset,
  PreviewQuality,
  ProjectDocument,
  ProjectSettings,
  TemplateDocument,
  TextPresetDefinition,
  ThemeMode,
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
  convertProjectToTemplate,
  getTimelineDuration,
  instantiateTemplateToProject,
  parseProjectFile,
  parseTemplateFile,
  replaceSlotMedia,
  serializeProjectFile,
  serializeTemplateFile,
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
import { OnboardingScreen, type RecentProjectEntry } from './components/OnboardingScreen';
import { SettingsModal } from './components/SettingsModal';
import { ShortcutsModal } from './components/ShortcutsModal';
import { TopBar } from './components/TopBar';
import { LeftLibraryPanel } from './components/LeftLibraryPanel';
import { PreviewMonitor } from './components/PreviewMonitor';
import { PrecisionInspector } from './components/PrecisionInspector';
import { TimelinePanel } from './components/TimelinePanel';
import { ExportModal } from './components/ExportModal';
import { PluginBuilderModal } from './components/PluginBuilderModal';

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

function createBlankProject(locale: Locale): ProjectDocument {
  const firstMedia = INITIAL_MEDIA_ASSETS[0];
  return {
    fileType: 'rustcut-project',
    schemaVersion: '1.0.0',
    id: `proj_blank_${Date.now()}`,
    name: locale === 'id' ? 'Proyek Baru 4K' : 'Untitled 4K Project',
    updatedAt: new Date().toISOString(),
    settings: {
      resolutionId: '4k-uhd',
      fps: 30,
      previewQuality: 'half',
      showSafeGuides: false,
      snapEnabled: true,
    },
    tracks: DEFAULT_TRACKS.map((tr) => ({ ...tr })),
    clips: [
      {
        id: `clip_v1_${Date.now()}`,
        trackId: 'track-v1',
        type: 'video',
        name: firstMedia.name,
        mediaId: firstMedia.id,
        startTime: 0,
        duration: 5.0,
        trimIn: 0,
        speed: 1,
        transform: { ...DEFAULT_TRANSFORM },
        transitionIn: 'none',
        transitionInDuration: 0,
        transitionOut: 'none',
        transitionOutDuration: 0,
        transitionEasing: 'ease-in-out',
        activePluginIds: [],
      },
      {
        id: `clip_c1_${Date.now() + 1}`,
        trackId: 'track-c1',
        type: 'color',
        name: 'Color Grade & LUT',
        startTime: 0,
        duration: 5.0,
        trimIn: 0,
        speed: 1,
        transform: { ...DEFAULT_TRANSFORM },
        transitionIn: 'none',
        transitionInDuration: 0,
        transitionOut: 'none',
        transitionOutDuration: 0,
        transitionEasing: 'linear',
        colorGrade: { ...DEFAULT_COLOR_GRADE, lutId: 'none' },
        activePluginIds: [],
      },
    ],
    media: INITIAL_MEDIA_ASSETS.map((m) => ({ ...m })),
  };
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
  const [timelineHeight, setTimelineHeight] = useState(244);
  const [timelineZoomPps, setTimelineZoomPps] = useState(74);

  const [templates, setTemplates] = useState<TemplateDocument[]>(BUILTIN_TEMPLATES);
  const [history, setHistory] = useState<HistoryState<ProjectDocument>>(() =>
    createHistory(createInitialProject())
  );
  const [recentProjects, setRecentProjects] = useState<RecentProjectEntry[]>(loadRecentProjects);
  const [plugins, setPlugins] = useState<RcPlugin[]>(INITIAL_PLUGINS);
  const [selectedClipId, setSelectedClipId] = useState<string | null>('clip-v1-1');
  const [currentTime, setCurrentTime] = useState(1.2);
  const [isPlaying, setIsPlaying] = useState(false);
  const [playbackRate, setPlaybackRate] = useState(1);
  const [lutSplitEnabled, setLutSplitEnabled] = useState(false);
  const [histogram, setHistogram] = useState<RgbHistogramBins | null>(null);

  const [settingsModalOpen, setSettingsModalOpen] = useState(false);
  const [shortcutsModalOpen, setShortcutsModalOpen] = useState(false);
  const [exportModalOpen, setExportModalOpen] = useState(false);
  const [pluginModalOpen, setPluginModalOpen] = useState(false);
  const [globalFileDragActive, setGlobalFileDragActive] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const project = history.present;
  const canUndo = history.past.length > 0;
  const canRedo = history.future.length > 0;

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const mediaCacheRef = useRef<MediaElementCache>({
    images: new Map(),
    videos: new Map(),
  });
  const toastTimerRef = useRef<number | null>(null);
  const lastContinuousEditTsRef = useRef<number>(0);
  const dragDepthRef = useRef(0);

  const t = DICTIONARY[locale];
  const totalDuration = useMemo(() => getTimelineDuration(project.clips), [project.clips]);
  const selectedClip = useMemo(
    () => project.clips.find((c) => c.id === selectedClipId) ?? null,
    [project.clips, selectedClipId]
  );
  const videoSlotClips = useMemo(
    () => project.clips.filter((c) => c.type === 'video' && c.trackId === 'track-v1'),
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

  // Smooth playback loop supporting J/K/L variable-speed & reverse shuttle
  useEffect(() => {
    if (!isPlaying || playbackRate === 0) return;
    let rafId = 0;
    let lastTs = performance.now();

    const tick = (now: number) => {
      const dt = Math.min(0.1, (now - lastTs) / 1000) * playbackRate;
      lastTs = now;
      setCurrentTime((prev) => {
        const next = prev + dt;
        if (next >= totalDuration) {
          setIsPlaying(false);
          setPlaybackRate(1);
          return totalDuration;
        }
        if (next <= 0 && playbackRate < 0) {
          setIsPlaying(false);
          setPlaybackRate(1);
          return 0;
        }
        return roundPrecision(next, 3);
      });
      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [isPlaying, playbackRate, totalDuration]);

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
        clips: prev.clips.map((c) =>
          c.id === clipId ? { ...c, transform: { ...c.transform, ...patch } } : c
        ),
      }));
    },
    [updateProjectContinuous]
  );

  const handleResetClipTransform = useCallback(
    (clipId: string) => {
      commitProject((prev) => ({
        ...prev,
        clips: prev.clips.map((c) =>
          c.id === clipId ? { ...c, transform: { ...DEFAULT_TRANSFORM } } : c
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
    if (!selectedClipId) return;
    commitProject((prev) => {
      const nextClips = splitClipAtTime(prev.clips, selectedClipId, currentTime);
      return nextClips === prev.clips ? prev : { ...prev, clips: nextClips };
    });
  }, [selectedClipId, currentTime, commitProject]);

  const handleDuplicateSelected = useCallback(() => {
    if (!selectedClip) return;
    const copy: Clip = {
      ...selectedClip,
      id: `clip_${Date.now()}`,
      name: `${selectedClip.name} (Copy)`,
      startTime: roundPrecision(selectedClip.startTime + selectedClip.duration, 2),
      slotId: undefined,
    };
    commitProject((prev) => ({ ...prev, clips: [...prev.clips, copy] }));
    setSelectedClipId(copy.id);
  }, [selectedClip, commitProject]);

  const handleDeleteSelected = useCallback(() => {
    if (!selectedClipId) return;
    commitProject((prev) => ({
      ...prev,
      clips: prev.clips.filter((c) => c.id !== selectedClipId),
    }));
    setSelectedClipId(null);
  }, [selectedClipId, commitProject]);

  // Open or Apply Template (from Onboarding or Workstation Library)
  const handleApplyTemplate = useCallback(
    (tpl: TemplateDocument) => {
      setIsPlaying(false);
      setPlaybackRate(1);
      const nextProject = instantiateTemplateToProject(
        tpl,
        project.media.length > 0 ? project.media : INITIAL_MEDIA_ASSETS,
        locale === 'id' ? tpl.nameId : tpl.nameEn
      );
      setHistory(createHistory(nextProject));
      setSelectedClipId(nextProject.clips[0]?.id ?? null);
      setCurrentTime(0.8);
      setShowOnboarding(false);
      recordRecentProject(nextProject);
      showToast(`${t.templateAppliedNotice}: ${locale === 'id' ? tpl.nameId : tpl.nameEn}`);
    },
    [project.media, locale, recordRecentProject, showToast, t.templateAppliedNotice]
  );

  const handleStartBlankProject = useCallback(() => {
    setIsPlaying(false);
    setPlaybackRate(1);
    const blank = createBlankProject(locale);
    setHistory(createHistory(blank));
    setSelectedClipId(blank.clips[0]?.id ?? null);
    setCurrentTime(0);
    setShowOnboarding(false);
    recordRecentProject(blank);
  }, [locale, recordRecentProject]);

  const handleOpenRecentProject = useCallback(
    (entry: RecentProjectEntry) => {
      const originTpl = templates.find((item) => item.id === entry.templateOriginId);
      if (originTpl) {
        const nextProject = instantiateTemplateToProject(
          originTpl,
          INITIAL_MEDIA_ASSETS,
          entry.name
        );
        setHistory(createHistory(nextProject));
        setSelectedClipId(nextProject.clips[0]?.id ?? null);
        setCurrentTime(0.8);
      }
      setShowOnboarding(false);
    },
    [templates]
  );

  // Import local video / image files into media bin
  const registerLocalFileAsAsset = useCallback((file: File): MediaAsset => {
    const isVideo = file.type.startsWith('video/');
    const url = URL.createObjectURL(file);
    return {
      id: `media_local_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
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
    (asset: MediaAsset, customStart?: number, trackId = 'track-v1') => {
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
    [project.clips, commitProject]
  );

  const handleDropMediaOnTrack = useCallback(
    (mediaId: string, startTime: number, trackId: string) => {
      const asset = project.media.find((m) => m.id === mediaId);
      if (!asset) return;
      handleAddMediaToTimeline(asset, startTime, trackId);
    },
    [project.media, handleAddMediaToTimeline]
  );

  const handleDropLocalFilesOnTrack = useCallback(
    (files: FileList, startTime: number, trackId: string) => {
      const first = files.item(0);
      if (!first) return;
      const asset = registerLocalFileAsAsset(first);
      const newClip: Clip = {
        id: `clip_vid_${Date.now()}`,
        trackId,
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
      showToast(`${asset.name} → ${trackId.toUpperCase()}`);
    },
    [registerLocalFileAsAsset, commitProject, showToast]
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

  // Transitions
  const handleApplyTransitionToClip = useCallback(
    (clipId: string, side: 'in' | 'out', transition: TransitionType) => {
      commitProject((prev) => ({
        ...prev,
        clips: prev.clips.map((c) => {
          if (c.id !== clipId) return c;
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
    const newColorClip: Clip = {
      id: `clip_color_${Date.now()}`,
      trackId: 'track-c1',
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
    commitProject((prev) => ({ ...prev, clips: [...prev.clips, newColorClip] }));
    setSelectedClipId(newColorClip.id);
  }, [currentTime, commitProject]);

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

  // Separate .rcproj and .rctpl file import/export
  const handleDownloadProjectFile = useCallback(() => {
    const slug = project.name.toLowerCase().replace(/[^a-z0-9]+/g, '_') || 'rustcut_project';
    downloadTextFile(`${slug}.rcproj`, serializeProjectFile(project));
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
        setHistory(createHistory(parsed));
        setSelectedClipId(parsed.clips[0]?.id ?? null);
        setCurrentTime(0);
        setShowOnboarding(false);
        recordRecentProject(parsed);
        showToast(`Opened ${parsed.name} (.rcproj)`);
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Invalid .rcproj file');
      }
    },
    [recordRecentProject, showToast]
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
          if (c.id !== clipId) return c;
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
        } else if (kind === 'media') {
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
          setExportModalOpen((v) => !v);
          return;
        }
        if (keyLower === 'd') {
          e.preventDefault();
          handleDuplicateSelected();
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

      // Alt + Left / Right: Nudge selected clip start time by 1 frame (Shift = 10 frames)
      if (e.altKey && (e.key === 'ArrowLeft' || e.key === 'ArrowRight') && selectedClip) {
        e.preventDefault();
        const frames = (e.key === 'ArrowRight' ? 1 : -1) * (e.shiftKey ? 10 : 1);
        const deltaSec = frames / project.settings.fps;
        const nextStart = Math.max(0, roundPrecision(selectedClip.startTime + deltaSec, 3));
        commitProject((prev) => ({
          ...prev,
          clips: prev.clips.map((c) =>
            c.id === selectedClip.id ? { ...c, startTime: nextStart } : c
          ),
        }));
        return;
      }

      // Playback & Frame Stepping
      if (e.code === 'Space') {
        e.preventDefault();
        setPlaybackRate(1);
        setIsPlaying((p) => !p);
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
        setCurrentTime(0);
      } else if (e.key === 'End') {
        e.preventDefault();
        setIsPlaying(false);
        setCurrentTime(totalDuration);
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
      } else if (keyLower === 'm' && !mod && selectedClipId) {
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
        handleDeleteSelected();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    showOnboarding,
    shortcutsModalOpen,
    settingsModalOpen,
    exportModalOpen,
    pluginModalOpen,
    isPlaying,
    playbackRate,
    project.settings.fps,
    project.settings.snapEnabled,
    project.settings.showSafeGuides,
    project.clips,
    selectedClip,
    selectedClipId,
    totalDuration,
    commitProject,
    handleUndo,
    handleRedo,
    handleDownloadProjectFile,
    handleDuplicateSelected,
    handleSplitSelected,
    handleDeleteSelected,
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
    async (onProgress: (pct: number) => void) => {
      const renderCanvas = document.createElement('canvas');
      const dims = getPreviewCanvasDimensions(resolutionSpec, 'full');
      renderCanvas.width = dims.width;
      renderCanvas.height = dims.height;
      const ctx = renderCanvas.getContext('2d', { willReadFrequently: true });
      if (!ctx) throw new Error('Canvas context unavailable');

      const stream = renderCanvas.captureStream(project.settings.fps);
      const mimeType = MediaRecorder.isTypeSupported('video/webm;codecs=vp9')
        ? 'video/webm;codecs=vp9'
        : 'video/webm';
      const recorder = new MediaRecorder(stream, {
        mimeType,
        videoBitsPerSecond: 8_000_000,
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
      const dur = Math.min(totalDuration, 14);

      for (let tSec = 0; tSec <= dur; tSec += stepSec) {
        renderFrameToCanvas(
          ctx,
          dims.width,
          dims.height,
          project,
          tSec,
          mediaCacheRef.current,
          plugins,
          true,
          null
        );
        onProgress(clamp((tSec / dur) * 100, 0, 99));
        await new Promise((r) => window.setTimeout(r, Math.round(1000 / fps)));
      }

      onProgress(100);
      recorder.stop();
      await done;
    },
    [project, plugins, resolutionSpec, totalDuration]
  );

  return (
    <>
      {showOnboarding ? (
        <OnboardingScreen
          templates={templates}
          recentProjects={recentProjects}
          locale={locale}
          t={t}
          onStartFromTemplate={handleApplyTemplate}
          onStartBlankProject={handleStartBlankProject}
          onOpenRecentProject={handleOpenRecentProject}
          onImportProjectFile={handleImportProjectFile}
          onImportTemplateFile={handleImportTemplateFile}
          onOpenSettings={() => setSettingsModalOpen(true)}
        />
      ) : (
        <div className="h-screen w-screen flex flex-col overflow-hidden bg-[#F2F2F2] dark:bg-[#121212] text-[#1A1A1A] dark:text-[#E2E2E2]">
          <TopBar
            projectName={project.name}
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
            onToggleRight={() => setRightCollapsed((v) => !v)}
            timelineCollapsed={timelineCollapsed}
            onToggleTimeline={() => setTimelineCollapsed((v) => !v)}
            onGoHome={() => {
              setIsPlaying(false);
              recordRecentProject(project);
              setShowOnboarding(true);
            }}
            onSaveProject={handleDownloadProjectFile}
            onSaveTemplate={() => setExportModalOpen(true)}
            onOpenSettings={() => setSettingsModalOpen(true)}
            onOpenShortcuts={() => setShortcutsModalOpen(true)}
            onOpenExportModal={() => setExportModalOpen(true)}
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
                  onApplyTemplate={handleApplyTemplate}
                  onImportTemplateFile={handleImportTemplateFile}
                  onImportProjectFile={handleImportProjectFile}
                  media={project.media}
                  onImportLocalMedia={handleImportLocalMedia}
                  onAddMediaToTimeline={(asset) => handleAddMediaToTimeline(asset)}
                  videoSlotClips={videoSlotClips}
                  selectedClip={selectedClip}
                  onReplaceClipMedia={handleReplaceClipMedia}
                  onReplaceSlotWithLocalFile={handleReplaceSlotWithLocalFile}
                  onAddTextPreset={(preset) => handleAddTextPreset(preset)}
                  onApplyTextPresetToSelected={handleApplyTextPresetToSelected}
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
              canvasRef={canvasRef}
              mediaCacheRef={mediaCacheRef}
              t={t}
            />

            {!rightCollapsed && (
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
                  selectedClip={selectedClip}
                  media={project.media}
                  plugins={plugins}
                  histogram={histogram}
                  locale={locale}
                  t={t}
                  onUpdateClip={handleUpdateClip}
                  onReplaceClipWithLocalFile={handleReplaceSlotWithLocalFile}
                  onImportCubeLut={handleImportCubeLut}
                  onOpenSettings={() => setSettingsModalOpen(true)}
                />
              </>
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
            selectedClipId={selectedClipId}
            currentTime={currentTime}
            totalDuration={totalDuration}
            snapEnabled={project.settings.snapEnabled}
            collapsed={timelineCollapsed}
            locale={locale}
            t={t}
            onSelectClip={setSelectedClipId}
            onSeek={(sec) => {
              setIsPlaying(false);
              setPlaybackRate(1);
              setCurrentTime(sec);
            }}
            onSplitSelected={handleSplitSelected}
            onDuplicateSelected={handleDuplicateSelected}
            onDeleteSelected={handleDeleteSelected}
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
            onMoveOrResizeClip={(clipId, startTime, duration, targetTrackId) =>
              handleUpdateClip(clipId, (c) => ({
                ...c,
                startTime,
                duration,
                trackId: targetTrackId ?? c.trackId,
              }))
            }
            onDropMediaOnClip={handleDropMediaOnClip}
            onDropMediaOnTrack={handleDropMediaOnTrack}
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
          />

          <ExportModal
            open={exportModalOpen}
            onClose={() => setExportModalOpen(false)}
            project={project}
            onDownloadProjectFile={handleDownloadProjectFile}
            onDownloadTemplateFile={handleDownloadTemplateFile}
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
        t={t}
      />

      {/* Keyboard Shortcuts, Scroll & Drag-and-Drop Reference Dialog (? / F1) */}
      <ShortcutsModal
        open={shortcutsModalOpen}
        onClose={() => setShortcutsModalOpen(false)}
        locale={locale}
        t={t}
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

      {/* Quiet Toast Feedback */}
      {toastMessage && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-4 right-4 z-50 px-3 py-1.5 rounded text-xs font-medium bg-[#1C1C1C] text-[#F0F0F0] border border-[#343434] shadow-xl"
        >
          {toastMessage}
        </div>
      )}
    </>
  );
}
