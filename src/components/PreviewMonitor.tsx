import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Grid2x2,
  Maximize2,
  Minimize2,
  Pause,
  Play,
  SkipBack,
  SkipForward,
  SplitSquareHorizontal,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type {
  Clip,
  RcPlugin,
  PreviewQuality,
  ProjectDocument,
  TransformConfig,
} from '../types/editor';
import type { Translations } from '../data/i18n';
import { RESOLUTION_PRESETS } from '../data/presets';
import {
  computeRgbHistogram,
  getPreviewCanvasDimensions,
  renderFrameToCanvas,
  type MediaElementCache,
  type RgbHistogramBins,
} from '../engine/canvasRenderer';
import { clamp, formatTimecode, roundPrecision } from '../engine/timecode';
import { formatDb, type StereoMeterReading } from '../engine/audioEngine';
import { evaluateTransformAtLocalTime } from '../engine/keyframeEngine';
import {
  collectReferencedMediaAssets,
  getProjectContentDuration,
  MAX_NEST_DEPTH,
  resolveLinkedProject,
} from '../engine/nestedProjectEngine';
import { evaluateActiveClipsAtTime } from '../engine/timelineEngine';

interface PreviewMonitorProps {
  project: ProjectDocument;
  linkedProjects: ReadonlyMap<string, ProjectDocument>;
  plugins: RcPlugin[];
  selectedClip: Clip | null;
  currentTime: number;
  totalDuration: number;
  isPlaying: boolean;
  playbackRate: number;
  lutSplitEnabled: boolean;
  onToggleLutSplit: () => void;
  onTogglePlay: () => void;
  onSeek: (time: number) => void;
  onStepFrame: (deltaFrames: number) => void;
  onChangePreviewQuality: (q: PreviewQuality) => void;
  onToggleSafeGuides: () => void;
  onUpdateClipTransform: (clipId: string, patch: Partial<TransformConfig>) => void;
  onDropMediaOnMonitor: (mediaId: string) => void;
  onDropLutOnMonitor: (lutId: string) => void;
  onHistogramChange: (data: RgbHistogramBins) => void;
  stereoMeter: StereoMeterReading;
  masterVolume: number;
  onMasterVolumeChange: (volume: number) => void;
  masterMuted: boolean;
  onToggleMasterMute: () => void;
  canvasRef: React.RefObject<HTMLCanvasElement | null>;
  mediaCacheRef: React.RefObject<MediaElementCache>;
  t: Translations;
}

export const PreviewMonitor: React.FC<PreviewMonitorProps> = ({
  project,
  linkedProjects,
  plugins,
  selectedClip,
  currentTime,
  totalDuration,
  isPlaying,
  playbackRate,
  lutSplitEnabled,
  onToggleLutSplit,
  onTogglePlay,
  onSeek,
  onStepFrame,
  onChangePreviewQuality,
  onToggleSafeGuides,
  onUpdateClipTransform,
  onDropMediaOnMonitor,
  onDropLutOnMonitor,
  onHistogramChange,
  stereoMeter,
  masterVolume,
  onMasterVolumeChange,
  masterMuted,
  onToggleMasterMute,
  canvasRef,
  mediaCacheRef,
  t,
}) => {
  const [lutSplitRatio, setLutSplitRatio] = useState(0.5);
  const [monitorDropActive, setMonitorDropActive] = useState(false);
  const [dragAxisSnap, setDragAxisSnap] = useState<{ x: boolean; y: boolean }>({
    x: false,
    y: false,
  });
  const [isDraggingTransform, setIsDraggingTransform] = useState(false);
  const [isScalingTransform, setIsScalingTransform] = useState(false);
  const [isTheaterFullscreen, setIsTheaterFullscreen] = useState(false);

  const stageBoxRef = useRef<HTMLDivElement>(null);
  const previewStageRef = useRef<HTMLDivElement>(null);
  const lastHistTsRef = useRef(0);
  const lastHistogramRef = useRef<RgbHistogramBins | null>(null);
  const onHistogramChangeRef = useRef(onHistogramChange);
  onHistogramChangeRef.current = onHistogramChange;

  const resolution =
    RESOLUTION_PRESETS.find((r) => r.id === project.settings.resolutionId) ??
    RESOLUTION_PRESETS[0];
  const { width: canvasWidth, height: canvasHeight } = getPreviewCanvasDimensions(
    resolution,
    project.settings.previewQuality
  );

  // Whether the selected video/text clip is currently visible at playhead and directly draggable
  const canDirectManipulate = useMemo(() => {
    if (!selectedClip || selectedClip.type === 'color' || selectedClip.type === 'audio') {
      return false;
    }
    return (
      currentTime >= selectedClip.startTime &&
      currentTime <= selectedClip.startTime + selectedClip.duration
    );
  }, [selectedClip, currentTime]);

  const liveTransform = useMemo(() => {
    if (!selectedClip) return null;
    const localTime = clamp(currentTime - selectedClip.startTime, 0, selectedClip.duration);
    return evaluateTransformAtLocalTime(selectedClip.transform, selectedClip.keyframes, localTime);
  }, [selectedClip, currentTime]);

  const shouldComputeHistogram = selectedClip?.type === 'color';
  const drawLatestRef = useRef<() => void>(() => {});
  const isMountedRef = useRef(true);

  useEffect(() => {
    isMountedRef.current = true;
    const cache = mediaCacheRef.current;
    return () => {
      isMountedRef.current = false;
      for (const vid of cache.videos.values()) {
        try {
          if (!vid.paused) vid.pause();
        } catch {
          // ignore
        }
      }
    };
  }, [mediaCacheRef]);

  // Preload project media into cache, synchronize active HTMLVideoElements, and render canvas
  useEffect(() => {
    const cache = mediaCacheRef.current;
    let mounted = true;

    const histogramsEqual = (a: RgbHistogramBins | null, b: RgbHistogramBins): boolean => {
      if (!a) return false;
      if (a.r.length !== b.r.length || a.g.length !== b.g.length || a.b.length !== b.b.length) {
        return false;
      }
      for (let i = 0; i < a.r.length; i++) {
        if (a.r[i] !== b.r[i] || a.g[i] !== b.g[i] || a.b[i] !== b.b[i]) return false;
      }
      return true;
    };

    let histRafId = 0;

    const triggerDraw = () => {
      if (!mounted || !isMountedRef.current) return;
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      if (!ctx) return;

      renderFrameToCanvas(
        ctx,
        canvasWidth,
        canvasHeight,
        project,
        currentTime,
        cache,
        plugins,
        isPlaying,
        lutSplitEnabled ? lutSplitRatio : null,
        linkedProjects
      );

      if (shouldComputeHistogram) {
        const now = performance.now();
        if (now - lastHistTsRef.current >= 90) {
          lastHistTsRef.current = now;
          const nextHist = computeRgbHistogram(ctx, canvasWidth, canvasHeight);
          if (!histogramsEqual(lastHistogramRef.current, nextHist)) {
            lastHistogramRef.current = nextHist;
            if (histRafId) window.cancelAnimationFrame(histRafId);
            histRafId = window.requestAnimationFrame(() => {
              histRafId = 0;
              if (mounted && isMountedRef.current) {
                onHistogramChangeRef.current(nextHist);
              }
            });
          }
        }
      }
    };

    drawLatestRef.current = triggerDraw;

    const allMediaAssets = collectReferencedMediaAssets(project, linkedProjects);
    for (const asset of allMediaAssets) {
      if (asset.kind === 'image') {
        const existingImg = cache.images.get(asset.id);
        if (!existingImg || existingImg.dataset.assetUrl !== asset.url) {
          const img = new Image();
          img.crossOrigin = 'anonymous';
          img.dataset.assetUrl = asset.url;
          img.onload = () => drawLatestRef.current();
          img.src = asset.url;
          cache.images.set(asset.id, img);
        }
      } else if (asset.kind === 'video') {
        if (asset.posterUrl) {
          const existingPoster = cache.images.get(asset.id);
          if (!existingPoster || existingPoster.dataset.assetUrl !== asset.posterUrl) {
            const posterImg = new Image();
            posterImg.crossOrigin = 'anonymous';
            posterImg.dataset.assetUrl = asset.posterUrl;
            posterImg.onload = () => drawLatestRef.current();
            posterImg.src = asset.posterUrl;
            cache.images.set(asset.id, posterImg);
          }
        }
        const existingVid = cache.videos.get(asset.id);
        if (!existingVid || existingVid.dataset.assetUrl !== asset.url) {
          if (existingVid) {
            try {
              existingVid.pause();
            } catch {
              // ignore
            }
          }
          const vid = document.createElement('video');
          vid.muted = true;
          vid.playsInline = true;
          vid.loop = true;
          vid.preload = 'auto';
          vid.crossOrigin = 'anonymous';
          vid.dataset.assetUrl = asset.url;
          vid.onloadeddata = () => drawLatestRef.current();
          vid.onseeked = () => drawLatestRef.current();
          vid.src = asset.url;
          cache.videos.set(asset.id, vid);
        }
      }
    }

    // Collect currently visible video media targets (including nested Live Link timelines)
    const activeTargets = new Map<string, { targetVideoTime: number; speed: number }>();
    const collectActiveVideos = (
      doc: ProjectDocument,
      docTime: number,
      speedMult: number,
      visited: Set<string>,
      depth: number
    ) => {
      const { videoClips } = evaluateActiveClipsAtTime(doc.tracks, doc.clips, docTime);
      for (const activeClip of videoClips) {
        const localTime = Math.max(0, docTime - activeClip.startTime);
        if (activeClip.linkedProjectId && depth < MAX_NEST_DEPTH) {
          const subProject = resolveLinkedProject(activeClip, linkedProjects);
          if (subProject && !visited.has(subProject.id)) {
            const subDuration = Math.max(0.2, getProjectContentDuration(subProject.clips));
            const subTime = clamp(activeClip.trimIn + localTime * activeClip.speed, 0, subDuration);
            const nextVisited = new Set(visited);
            nextVisited.add(subProject.id);
            collectActiveVideos(subProject, subTime, speedMult * activeClip.speed, nextVisited, depth + 1);
          }
        } else if (activeClip.mediaId) {
          const mediaAsset = doc.media.find((m) => m.id === activeClip.mediaId);
          if (mediaAsset?.kind === 'video') {
            const videoEl = cache.videos.get(mediaAsset.id);
            const durationSec =
              videoEl && Number.isFinite(videoEl.duration) && videoEl.duration > 0.2
                ? videoEl.duration
                : Math.max(0.5, mediaAsset.duration);
            const targetVideoTime =
              (activeClip.trimIn + localTime * activeClip.speed) % durationSec;
            activeTargets.set(mediaAsset.id, {
              targetVideoTime,
              speed: speedMult * activeClip.speed,
            });
          }
        }
      }
    };
    collectActiveVideos(project, currentTime, 1, new Set([project.id]), 0);

    // Sync active video elements (play forward smoothly, pause & frame-seek when paused/reverse)
    for (const [mediaId, vid] of cache.videos.entries()) {
      const target = activeTargets.get(mediaId);
      if (!target) {
        if (!vid.paused) {
          try {
            vid.pause();
          } catch {
            // ignore
          }
        }
        continue;
      }

      if (isPlaying && playbackRate > 0) {
        const desiredRate = clamp(target.speed * playbackRate, 0.25, 4);
        if (Math.abs(vid.playbackRate - desiredRate) > 0.01) {
          try {
            vid.playbackRate = desiredRate;
          } catch {
            // ignore unsupported playbackRate
          }
        }
        if (
          vid.readyState >= 1 &&
          !vid.seeking &&
          Math.abs(vid.currentTime - target.targetVideoTime) > 0.24
        ) {
          try {
            vid.currentTime = target.targetVideoTime;
          } catch {
            // ignore seek race
          }
        }
        if (vid.paused) {
          void vid.play().catch(() => {});
        }
      } else {
        if (!vid.paused) {
          try {
            vid.pause();
          } catch {
            // ignore
          }
        }
        if (
          vid.readyState >= 1 &&
          !vid.seeking &&
          Math.abs(vid.currentTime - target.targetVideoTime) > 0.04
        ) {
          try {
            vid.currentTime = target.targetVideoTime;
          } catch {
            // ignore seek race
          }
        }
      }
    }

    triggerDraw();
    return () => {
      mounted = false;
      if (histRafId) window.cancelAnimationFrame(histRafId);
    };
  }, [
    project,
    linkedProjects,
    plugins,
    currentTime,
    isPlaying,
    playbackRate,
    canvasWidth,
    canvasHeight,
    lutSplitEnabled,
    lutSplitRatio,
    shouldComputeHistogram,
    canvasRef,
    mediaCacheRef,
  ]);

  // Non-passive native wheel listener for frame-accurate scrub & Ctrl+Wheel clip scaling
  useEffect(() => {
    const el = previewStageRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      if (
        (e.ctrlKey || e.metaKey) &&
        selectedClip &&
        liveTransform &&
        selectedClip.type !== 'color' &&
        selectedClip.type !== 'audio'
      ) {
        const deltaScale = e.deltaY < 0 ? 4 : -4;
        const nextScale = roundPrecision(
          clamp(liveTransform.scale + deltaScale, 10, 300),
          1
        );
        onUpdateClipTransform(selectedClip.id, { scale: nextScale });
        return;
      }
      const frames = (e.deltaY > 0 ? 1 : -1) * (e.shiftKey ? 5 : 1);
      onStepFrame(frames);
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, [selectedClip, liveTransform, onUpdateClipTransform, onStepFrame]);

  // Escape key exits Theater Fullscreen cleanly
  useEffect(() => {
    if (!isTheaterFullscreen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        setIsTheaterFullscreen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [isTheaterFullscreen]);

  // Direct canvas drag for selected video/text transform X/Y with magnetic center snap
  const handleStagePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!canDirectManipulate || !selectedClip || !liveTransform) return;
    if ((e.target as HTMLElement).dataset.role === 'lut-split-handle') return;
    if ((e.target as HTMLElement).dataset.role === 'scale-handle') return;

    const box = stageBoxRef.current?.getBoundingClientRect();
    if (!box || box.height <= 0) return;

    e.preventDefault();
    setIsDraggingTransform(true);
    const startClientX = e.clientX;
    const startClientY = e.clientY;
    const origX = liveTransform.x;
    const origY = liveTransform.y;
    const pxToModel = 1080 / box.height;

    const onMove = (ev: PointerEvent) => {
      const dx = (ev.clientX - startClientX) * pxToModel;
      const dy = (ev.clientY - startClientY) * pxToModel;
      let nextX = roundPrecision(clamp(origX + dx, -1920, 1920), 1);
      let nextY = roundPrecision(clamp(origY + dy, -1080, 1080), 1);
      const snapX = Math.abs(nextX) < 12;
      const snapY = Math.abs(nextY) < 12;
      if (snapX) nextX = 0;
      if (snapY) nextY = 0;
      setDragAxisSnap({ x: snapX, y: snapY });
      onUpdateClipTransform(selectedClip.id, { x: nextX, y: nextY });
    };

    const onUp = () => {
      setIsDraggingTransform(false);
      setDragAxisSnap({ x: false, y: false });
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  // Corner scale handle drag
  const handleScaleHandleDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!canDirectManipulate || !selectedClip || !liveTransform) return;
    e.stopPropagation();
    e.preventDefault();
    setIsScalingTransform(true);
    const startX = e.clientX;
    const startScale = liveTransform.scale;

    const onMove = (ev: PointerEvent) => {
      const deltaPct = (ev.clientX - startX) * 0.45;
      const nextScale = roundPrecision(clamp(startScale + deltaPct, 10, 300), 1);
      onUpdateClipTransform(selectedClip.id, { scale: nextScale });
    };
    const onUp = () => {
      setIsScalingTransform(false);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  // Draggable vertical LUT Before/After wipe bar
  const handleSplitPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.stopPropagation();
    e.preventDefault();
    const box = stageBoxRef.current?.getBoundingClientRect();
    if (!box || box.width <= 0) return;

    const updateSplit = (clientX: number) => {
      const ratio = clamp((clientX - box.left) / box.width, 0.05, 0.95);
      setLutSplitRatio(roundPrecision(ratio, 3));
    };

    updateSplit(e.clientX);
    const onMove = (ev: PointerEvent) => updateSplit(ev.clientX);
    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  return (
    <section
      aria-label="Video Preview Monitor"
      data-fullscreen={isTheaterFullscreen ? 'true' : 'false'}
      className={
        isTheaterFullscreen
          ? 'fixed inset-0 z-50 flex flex-col bg-[#E6E6E6] dark:bg-[#0D0D0D]'
          : 'flex-1 min-w-0 min-h-0 flex flex-col bg-[#E6E6E6] dark:bg-[#111111]'
      }
    >
      {/* Monitor Top Utility Strip */}
      <div className="h-8 shrink-0 px-3 flex items-center justify-between gap-3 border-b border-[#D6D6D6] dark:border-[#242424] bg-[#EFEFEF] dark:bg-[#161616] select-none">
        <div className="flex items-center gap-2 text-[11px] text-[#555555] dark:text-[#8E8E8E] font-mono-tabular truncate">
          <span className="font-semibold text-[#181818] dark:text-[#E2E2E2]">
            {resolution.width}×{resolution.height}
          </span>
          <span aria-hidden="true">·</span>
          <span>{resolution.aspectLabel}</span>
          <span aria-hidden="true">·</span>
          <span>{project.settings.fps} fps</span>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {/* Lightweight Proxy Quality Selector with quiet Pratinjau label */}
          <div className="flex items-center gap-1.5" title={t.previewProxyLabel}>
            <span className="hidden md:inline text-[10px] text-[#666666] dark:text-[#848484]">
              {t.previewQualityShort}
            </span>
            <div
              role="group"
              aria-label={t.previewProxyLabel}
              className="flex items-center gap-0.5 p-0.5 rounded bg-[#E0E0E0] dark:bg-[#1E1E1E] border border-[#CCCCCC] dark:border-[#2B2B2B]"
            >
              {(
                [
                  { id: 'quarter', label: t.proxyQuarter },
                  { id: 'half', label: t.proxyHalf },
                  { id: 'full', label: t.proxyFull },
                ] as Array<{ id: PreviewQuality; label: string }>
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => onChangePreviewQuality(opt.id)}
                  className={`px-2 py-0.5 rounded-xs text-[10px] font-medium transition-colors whitespace-nowrap cursor-pointer ${
                    project.settings.previewQuality === opt.id
                      ? 'bg-white dark:bg-[#2F2F2F] text-[#111111] dark:text-[#F0F0F0]'
                      : 'text-[#606060] dark:text-[#8E8E8E] hover:text-[#111111] dark:hover:text-[#DCDCDC]'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {/* Before/After LUT Split Wipe Toggle */}
          <button
            type="button"
            onClick={onToggleLutSplit}
            aria-pressed={lutSplitEnabled}
            aria-label={t.compareLut}
            title={`${t.compareLut} (Shift+D)`}
            className={`flex items-center gap-1 px-2 py-1 rounded-xs text-[10px] font-medium border transition-colors whitespace-nowrap cursor-pointer ${
              lutSplitEnabled
                ? 'border-[#E59A3C] bg-[#E59A3C]/15 text-[#9C5C0E] dark:text-[#E59A3C]'
                : 'border-[#CCCCCC] dark:border-[#2B2B2B] text-[#555555] dark:text-[#969696] hover:text-[#111111] dark:hover:text-[#E0E0E0]'
            }`}
          >
            <SplitSquareHorizontal className="w-3 h-3" />
            <span className="hidden md:inline">{t.compareLut}</span>
          </button>

          {/* Safe Area Guides Toggle */}
          <button
            type="button"
            onClick={onToggleSafeGuides}
            aria-pressed={project.settings.showSafeGuides}
            aria-label={t.safeGuides}
            title={`${t.safeGuides} (G)`}
            className={`flex items-center gap-1 px-2 py-1 rounded-xs text-[10px] font-medium border transition-colors whitespace-nowrap cursor-pointer ${
              project.settings.showSafeGuides
                ? 'border-[#E59A3C] bg-[#E59A3C]/15 text-[#9C5C0E] dark:text-[#E59A3C]'
                : 'border-[#CCCCCC] dark:border-[#2B2B2B] text-[#555555] dark:text-[#969696] hover:text-[#111111] dark:hover:text-[#E0E0E0]'
            }`}
          >
            <Grid2x2 className="w-3 h-3" />
            <span className="hidden lg:inline">{t.safeGuides}</span>
          </button>

          {/* Theater / Fullscreen Monitor Toggle */}
          <button
            type="button"
            data-testid="btn-preview-fullscreen"
            onClick={() => setIsTheaterFullscreen((v) => !v)}
            aria-pressed={isTheaterFullscreen}
            aria-label={isTheaterFullscreen ? t.exitFullscreen : t.enterFullscreen}
            title={isTheaterFullscreen ? t.exitFullscreen : t.enterFullscreen}
            className={`p-1 rounded-xs border transition-colors cursor-pointer ${
              isTheaterFullscreen
                ? 'border-[#E59A3C] bg-[#E59A3C]/15 text-[#9C5C0E] dark:text-[#E59A3C]'
                : 'border-[#CCCCCC] dark:border-[#2B2B2B] text-[#555555] dark:text-[#969696] hover:text-[#111111] dark:hover:text-[#E0E0E0]'
            }`}
          >
            {isTheaterFullscreen ? (
              <Minimize2 className="w-3.5 h-3.5" />
            ) : (
              <Maximize2 className="w-3.5 h-3.5" />
            )}
          </button>
        </div>
      </div>

      {/* Main Canvas Stage (Wheel = frame scrub, Ctrl+Wheel = clip scale, Drop = swap media/LUT) */}
      <div
        ref={previewStageRef}
        data-testid="preview-stage"
        className="flex-1 min-h-0 flex items-center justify-center p-4 overflow-hidden"
      >
        <div
          ref={stageBoxRef}
          onPointerDown={handleStagePointerDown}
          onDragOver={(e) => {
            const types = Array.from(e.dataTransfer.types);
            if (
              types.includes('application/x-rustcut-media') ||
              types.includes('application/x-rustcut-lut')
            ) {
              e.preventDefault();
              setMonitorDropActive(true);
            }
          }}
          onDragLeave={() => setMonitorDropActive(false)}
          onDrop={(e) => {
            setMonitorDropActive(false);
            const mediaId = e.dataTransfer.getData('application/x-rustcut-media');
            if (mediaId) {
              e.preventDefault();
              e.stopPropagation();
              onDropMediaOnMonitor(mediaId);
              return;
            }
            const lutId = e.dataTransfer.getData('application/x-rustcut-lut');
            if (lutId) {
              e.preventDefault();
              e.stopPropagation();
              onDropLutOnMonitor(lutId);
            }
          }}
          className={`relative max-w-full max-h-full flex items-center justify-center overflow-hidden border shadow-2xl bg-black ${
            monitorDropActive
              ? 'border-[#E59A3C] ring-2 ring-[#E59A3C]/50'
              : 'border-[#C6C6C6] dark:border-[#262626]'
          } ${canDirectManipulate ? 'cursor-move' : 'cursor-default'}`}
          style={{
            aspectRatio: `${resolution.width} / ${resolution.height}`,
            height: resolution.height > resolution.width ? '100%' : 'auto',
            width: resolution.width >= resolution.height ? '100%' : 'auto',
            maxHeight: '100%',
            maxWidth: '100%',
          }}
        >
          <canvas
            ref={canvasRef}
            data-testid="preview-canvas"
            width={canvasWidth}
            height={canvasHeight}
            className="w-full h-full block object-contain pointer-events-none"
          />

          {/* Center Magnetic Snap Crosshair Feedback During Direct Canvas Drag */}
          {isDraggingTransform && (
            <div className="absolute inset-0 pointer-events-none">
              {dragAxisSnap.x && (
                <div className="absolute top-0 bottom-0 left-1/2 w-px bg-[#E59A3C]/85" />
              )}
              {dragAxisSnap.y && (
                <div className="absolute left-0 right-0 top-1/2 h-px bg-[#E59A3C]/85" />
              )}
            </div>
          )}

          {/* Selection Bounding Frame & Corner Scale Handle for Selected Visual Clip */}
          {!isPlaying && !isTheaterFullscreen && canDirectManipulate && selectedClip && liveTransform && (
            <div
              data-testid="preview-selection-frame"
              className="absolute inset-2 pointer-events-none border border-[#E59A3C]/50"
            >
              {/* Subtle Corner Brackets (Top-Left, Top-Right, Bottom-Left) */}
              <span
                aria-hidden="true"
                className="absolute -top-[1px] -left-[1px] w-2.5 h-2.5 border-t-2 border-l-2 border-[#E59A3C]"
              />
              <span
                aria-hidden="true"
                className="absolute -top-[1px] -right-[1px] w-2.5 h-2.5 border-t-2 border-r-2 border-[#E59A3C]"
              />
              <span
                aria-hidden="true"
                className="absolute -bottom-[1px] -left-[1px] w-2.5 h-2.5 border-b-2 border-l-2 border-[#E59A3C]"
              />

              {/* Transient Transform Coordinates Readout while Dragging / Scaling */}
              {(isDraggingTransform || isScalingTransform) && (
                <div className="absolute top-1.5 left-1.5 px-1.5 py-0.5 rounded-xs bg-black/80 border border-[#E59A3C]/60 text-[9px] font-mono-tabular text-[#F5E6CC]">
                  X {liveTransform.x} · Y {liveTransform.y} · {liveTransform.scale}%
                </div>
              )}

              {/* Interactive Bottom-Right Scale Handle */}
              <div
                data-role="scale-handle"
                onPointerDown={handleScaleHandleDown}
                title={`${t.scale}: ${liveTransform.scale}% · ${t.scaleHandleHint}`}
                className="pointer-events-auto absolute -bottom-1.5 -right-1.5 w-3.5 h-3.5 rounded-xs border-2 border-[#E59A3C] bg-[#141414] hover:bg-[#E59A3C] cursor-nwse-resize shadow-sm transition-colors"
              />
            </div>
          )}

          {/* Draggable LUT Split Wipe Handle */}
          {lutSplitEnabled && (
            <div
              data-role="lut-split-handle"
              onPointerDown={handleSplitPointerDown}
              style={{ left: `${lutSplitRatio * 100}%` }}
              aria-label="Drag LUT split comparison handle"
              className="absolute top-0 bottom-0 -ml-2 w-4 cursor-ew-resize flex items-center justify-center z-10"
            >
              <div className="w-5 h-7 rounded-xs bg-[#181818]/90 border border-[#E59A3C] flex items-center justify-center shadow-md pointer-events-none">
                <span className="w-0.5 h-3 bg-[#E59A3C] rounded-full" />
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Full-Width Precision Timeline Scrub Rail */}
      <div className="h-3.5 shrink-0 px-3 flex items-center border-t border-[#D6D6D6] dark:border-[#242424] bg-[#E8E8E8] dark:bg-[#131313] select-none">
        <div className="relative w-full h-3 flex items-center">
          <div className="absolute left-0 right-0 h-[3px] rounded-full bg-[#CCCCCC] dark:bg-[#282828] overflow-hidden pointer-events-none">
            <div
              className="h-full bg-[#B96F12] dark:bg-[#E59A3C]"
              style={{
                width: `${totalDuration > 0 ? clamp((currentTime / totalDuration) * 100, 0, 100) : 0}%`,
              }}
            />
          </div>
          <input
            type="range"
            data-testid="preview-scrub-slider"
            aria-label="Preview scrub slider"
            min={0}
            max={Math.max(0.01, totalDuration)}
            step={1 / project.settings.fps}
            value={Math.min(currentTime, totalDuration)}
            onChange={(e) => onSeek(Number.parseFloat(e.target.value))}
            className="relative z-10 w-full nle-slider bg-transparent cursor-pointer"
          />
        </div>
      </div>

      {/* Transport & SMPTE Timecode Bar */}
      <div className="h-10 shrink-0 px-4 flex items-center justify-between gap-4 border-t border-[#DCDCDC] dark:border-[#202020] bg-[#EFEFEF] dark:bg-[#161616] select-none">
        <div className="flex items-center gap-1.5 font-mono-tabular text-xs">
          <span
            data-testid="current-timecode"
            className="font-semibold text-[#B96F12] dark:text-[#E59A3C]"
          >
            {formatTimecode(currentTime, project.settings.fps)}
          </span>
          <span className="text-[#999999] dark:text-[#555555]">/</span>
          <span className="text-[#666666] dark:text-[#8A8A8A]">
            {formatTimecode(totalDuration, project.settings.fps)}
          </span>
          {isPlaying && playbackRate !== 1 && (
            <span className="ml-1 text-[10px] font-semibold text-[#B96F12] dark:text-[#E59A3C]">
              {playbackRate > 0 ? `${playbackRate}x` : `${playbackRate}x`}
            </span>
          )}
        </div>

        {/* Center Playback Controls */}
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => onSeek(0)}
            aria-label={t.jumpStart}
            title={t.jumpStart}
            className="p-1.5 rounded text-[#555555] dark:text-[#9A9A9A] hover:bg-[#DFDFDF] dark:hover:bg-[#252525] hover:text-[#111111] dark:hover:text-[#F0F0F0] transition-colors cursor-pointer"
          >
            <SkipBack className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => onStepFrame(-1)}
            aria-label={t.stepBack}
            title={t.stepBack}
            className="p-1.5 rounded text-[#555555] dark:text-[#9A9A9A] hover:bg-[#DFDFDF] dark:hover:bg-[#252525] hover:text-[#111111] dark:hover:text-[#F0F0F0] transition-colors cursor-pointer"
          >
            <ChevronLeft className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={onTogglePlay}
            aria-label={isPlaying ? t.pause : t.play}
            title={isPlaying ? t.pause : t.play}
            className="mx-1 w-7 h-7 rounded flex items-center justify-center bg-[#222222] hover:bg-[#333333] text-white dark:bg-[#2B2B2B] dark:hover:bg-[#3A3A3A] dark:text-[#E59A3C] border border-transparent dark:border-[#3A3A3A] transition-colors cursor-pointer"
          >
            {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5 ml-0.5" />}
          </button>
          <button
            type="button"
            onClick={() => onStepFrame(1)}
            aria-label={t.stepForward}
            title={t.stepForward}
            className="p-1.5 rounded text-[#555555] dark:text-[#9A9A9A] hover:bg-[#DFDFDF] dark:hover:bg-[#252525] hover:text-[#111111] dark:hover:text-[#F0F0F0] transition-colors cursor-pointer"
          >
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => onSeek(totalDuration)}
            aria-label={t.jumpEnd}
            title={t.jumpEnd}
            className="p-1.5 rounded text-[#555555] dark:text-[#9A9A9A] hover:bg-[#DFDFDF] dark:hover:bg-[#252525] hover:text-[#111111] dark:hover:text-[#F0F0F0] transition-colors cursor-pointer"
          >
            <SkipForward className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Right Stereo L/R dB Audio Level Meter + Master Mute + Scrubber */}
        <div className="flex items-center gap-2.5 shrink-0">
          <div
            data-testid="stereo-meter"
            aria-label={t.stereoMeterLabel}
            className="flex items-center gap-1.5 px-2 py-1 rounded-xs bg-[#E2E2E2] dark:bg-[#111111] border border-[#CCCCCC] dark:border-[#262626]"
          >
            <button
              type="button"
              data-testid="master-mute-btn"
              onClick={onToggleMasterMute}
              aria-pressed={masterMuted}
              aria-label={masterMuted ? t.masterUnmute : t.masterMute}
              title={masterMuted ? t.masterUnmute : t.masterMute}
              className={`p-0.5 rounded-xs transition-colors cursor-pointer ${
                masterMuted
                  ? 'text-red-500'
                  : 'text-[#444444] dark:text-[#9A9A9A] hover:text-[#111111] dark:hover:text-[#F0F0F0]'
              }`}
            >
              {masterMuted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
            </button>

            <div className="flex flex-col gap-0.5 w-16">
              {[
                { ch: 'L', norm: stereoMeter.leftNorm },
                { ch: 'R', norm: stereoMeter.rightNorm },
              ].map((bar) => (
                <div key={bar.ch} className="flex items-center gap-1">
                  <span className="text-[8px] font-mono-tabular text-[#777777] w-2 leading-none">
                    {bar.ch}
                  </span>
                  <div className="flex-1 h-1.5 rounded-[1px] bg-[#CCCCCC] dark:bg-[#222222] overflow-hidden relative">
                    <div
                      style={{ width: `${Math.round(clamp(bar.norm, 0, 1) * 100)}%` }}
                      className="h-full transition-[width] duration-75"
                      data-level={Math.round(clamp(bar.norm, 0, 1) * 100)}
                    >
                      <div
                        className="h-full w-16"
                        style={{
                          background:
                            'linear-gradient(90deg, #2F8F83 0%, #4BB8AA 58%, #E59A3C 82%, #DC2626 96%)',
                        }}
                      />
                    </div>
                  </div>
                </div>
              ))}
            </div>

            <span
              data-testid="stereo-meter-db"
              className={`text-[9px] font-mono-tabular w-11 text-right leading-none ${
                stereoMeter.peakClip
                  ? 'text-red-500 font-bold'
                  : 'text-[#555555] dark:text-[#8E8E8E]'
              }`}
            >
              {formatDb(Math.max(stereoMeter.leftDb, stereoMeter.rightDb))}
            </span>
          </div>

          {/* Real Master Output Volume Control (0%–150%) */}
          <div className="hidden lg:flex items-center gap-1.5 w-28">
            <input
              type="range"
              data-testid="master-volume-slider"
              aria-label={`Master ${t.audioVolume}`}
              title={`Master ${t.audioVolume} (${masterMuted ? 0 : Math.round(masterVolume * 100)}%)`}
              min={0}
              max={1.5}
              step={0.05}
              value={masterMuted ? 0 : masterVolume}
              onChange={(e) => onMasterVolumeChange(Number.parseFloat(e.target.value))}
              className="w-full nle-slider bg-[#CCCCCC] dark:bg-[#2C2C2C] cursor-pointer"
            />
            <span
              data-testid="master-volume-readout"
              className="text-[9px] font-mono-tabular text-[#555555] dark:text-[#8E8E8E] w-8 text-right shrink-0"
            >
              {masterMuted ? '0%' : `${Math.round(masterVolume * 100)}%`}
            </span>
          </div>
        </div>
      </div>
    </section>
  );
};
