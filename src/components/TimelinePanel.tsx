import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Copy,
  Eye,
  EyeOff,
  Lock,
  Magnet,
  Palette,
  RotateCcw,
  Scissors,
  Trash2,
  Unlock,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import type { Clip, Locale, MediaAsset, Track, TransitionType } from '../types/editor';
import type { Translations } from '../data/i18n';
import { clamp, roundPrecision, snapTime, stepFrame } from '../engine/timecode';
import { computeAnchoredTimelineZoom } from '../engine/shortcuts';

interface TimelinePanelProps {
  heightPx: number;
  pixelsPerSecond: number;
  onZoomChange: (pps: number) => void;
  fps: number;
  tracks: Track[];
  clips: Clip[];
  media: MediaAsset[];
  selectedClipId: string | null;
  currentTime: number;
  totalDuration: number;
  snapEnabled: boolean;
  collapsed: boolean;
  locale: Locale;
  t: Translations;
  onSelectClip: (clipId: string | null) => void;
  onSeek: (time: number) => void;
  onSplitSelected: () => void;
  onDuplicateSelected: () => void;
  onDeleteSelected: () => void;
  onResetClipTransform: (clipId: string) => void;
  onToggleSnap: () => void;
  onToggleCollapse: () => void;
  onToggleTrackVisible: (trackId: string) => void;
  onToggleTrackLock: (trackId: string) => void;
  onMoveOrResizeClip: (
    clipId: string,
    startTime: number,
    duration: number,
    targetTrackId?: string
  ) => void;
  onDropMediaOnClip: (clipId: string, mediaId: string) => void;
  onDropMediaOnTrack: (mediaId: string, startTime: number, trackId: string) => void;
  onDropLocalFilesOnClip: (clipId: string, file: File) => void;
  onDropLocalFilesOnTrack: (files: FileList, startTime: number, trackId: string) => void;
  onDropTextPresetOnTrack: (presetId: string, startTime: number, trackId: string) => void;
  onDropTransitionOnClip: (
    clipId: string,
    side: 'in' | 'out',
    transition: TransitionType
  ) => void;
  onDropLutOnTrack: (lutId: string) => void;
  onDropPluginOnClip: (clipId: string, pluginId: string) => void;
  onAddColorLayer: () => void;
}

interface ContextMenuState {
  clipId: string;
  x: number;
  y: number;
}

interface ClipDropHighlight {
  clipId: string;
  mode: 'replace' | 'transition-in' | 'transition-out' | 'plugin';
}

interface LaneDropGuide {
  trackId: string;
  timeSec: number;
}

export const TimelinePanel: React.FC<TimelinePanelProps> = ({
  heightPx,
  pixelsPerSecond,
  onZoomChange,
  fps,
  tracks,
  clips,
  media,
  selectedClipId,
  currentTime,
  totalDuration,
  snapEnabled,
  collapsed,
  locale,
  t,
  onSelectClip,
  onSeek,
  onSplitSelected,
  onDuplicateSelected,
  onDeleteSelected,
  onResetClipTransform,
  onToggleSnap,
  onToggleCollapse,
  onToggleTrackVisible,
  onToggleTrackLock,
  onMoveOrResizeClip,
  onDropMediaOnClip,
  onDropMediaOnTrack,
  onDropLocalFilesOnClip,
  onDropLocalFilesOnTrack,
  onDropTextPresetOnTrack,
  onDropTransitionOnClip,
  onDropLutOnTrack,
  onDropPluginOnClip,
  onAddColorLayer,
}) => {
  const [clipDropHighlight, setClipDropHighlight] = useState<ClipDropHighlight | null>(null);
  const [laneDropGuide, setLaneDropGuide] = useState<LaneDropGuide | null>(null);
  const [contextMenu, setContextMenu] = useState<ContextMenuState | null>(null);
  const timelineScrollRef = useRef<HTMLDivElement>(null);
  const rulerRef = useRef<HTMLDivElement>(null);
  const headersScrollRef = useRef<HTMLDivElement>(null);

  const mediaMap = useMemo(() => new Map(media.map((m) => [m.id, m])), [media]);

  useEffect(() => {
    if (!contextMenu) return;
    const close = () => setContextMenu(null);
    window.addEventListener('mousedown', close);
    window.addEventListener('blur', close);
    return () => {
      window.removeEventListener('mousedown', close);
      window.removeEventListener('blur', close);
    };
  }, [contextMenu]);

  const visibleDuration = Math.max(totalDuration + 4, 16);
  const timelineWidthPx = Math.round(visibleDuration * pixelsPerSecond);
  const playheadPx = currentTime * pixelsPerSecond;

  const getSnapTargets = (excludeClipId?: string): number[] => {
    const targets: number[] = [0, currentTime];
    for (const c of clips) {
      if (c.id === excludeClipId) continue;
      targets.push(c.startTime, roundPrecision(c.startTime + c.duration, 3));
    }
    return targets;
  };

  // Sync vertical scroll between clip lanes and left track headers
  const handleLanesScroll = () => {
    if (headersScrollRef.current && timelineScrollRef.current) {
      headersScrollRef.current.scrollTop = timelineScrollRef.current.scrollTop;
    }
  };

  // Non-passive native wheel listener for Timeline Lanes & Ruler
  useEffect(() => {
    const container = timelineScrollRef.current;
    if (!container || collapsed) return;

    const onWheel = (e: WheelEvent) => {
      if (e.ctrlKey || e.metaKey) {
        e.preventDefault();
        const rect = container.getBoundingClientRect();
        const pointerOffsetX = Math.max(0, e.clientX - rect.left);
        const { nextPps, nextScrollLeft } = computeAnchoredTimelineZoom({
          currentPps: pixelsPerSecond,
          deltaY: e.deltaY,
          pointerOffsetX,
          currentScrollLeft: container.scrollLeft,
        });
        onZoomChange(nextPps);
        window.requestAnimationFrame(() => {
          if (timelineScrollRef.current) {
            timelineScrollRef.current.scrollLeft = nextScrollLeft;
          }
        });
        return;
      }

      const rulerEl = rulerRef.current;
      const isOverRuler = Boolean(rulerEl && rulerEl.contains(e.target as Node));

      if (e.altKey || isOverRuler) {
        e.preventDefault();
        const deltaFrames = (e.deltaY > 0 ? 1 : -1) * (e.shiftKey ? 5 : 1);
        onSeek(clamp(stepFrame(currentTime, fps, deltaFrames), 0, visibleDuration));
        return;
      }

      const canScrollVertically = container.scrollHeight > container.clientHeight + 2;
      if (e.shiftKey || (!canScrollVertically && Math.abs(e.deltaY) > Math.abs(e.deltaX))) {
        const delta = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
        if (delta !== 0) {
          e.preventDefault();
          container.scrollLeft += delta;
        }
      }
    };

    container.addEventListener('wheel', onWheel, { passive: false });
    return () => container.removeEventListener('wheel', onWheel);
  }, [collapsed, pixelsPerSecond, onZoomChange, currentTime, fps, visibleDuration, onSeek]);

  const handleRulerPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const updateFromClientX = (clientX: number) => {
      const relX = Math.max(0, clientX - rect.left);
      const rawTime = relX / pixelsPerSecond;
      const nextTime = snapEnabled
        ? snapTime(rawTime, getSnapTargets(), 10 / pixelsPerSecond)
        : roundPrecision(rawTime, 3);
      onSeek(Math.min(visibleDuration, Math.max(0, nextTime)));
    };

    updateFromClientX(e.clientX);
    const onMove = (ev: PointerEvent) => updateFromClientX(ev.clientX);
    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  const startClipDrag = (
    e: React.PointerEvent,
    clip: Clip,
    mode: 'move' | 'trim-left' | 'trim-right',
    trackLocked: boolean
  ) => {
    if (e.button !== 0) return;
    e.stopPropagation();
    setContextMenu(null);
    onSelectClip(clip.id);
    if (trackLocked) return;

    const originX = e.clientX;
    const origStart = clip.startTime;
    const origDur = clip.duration;
    const targets = getSnapTargets(clip.id);
    const snapSec = 10 / pixelsPerSecond;

    const onMove = (ev: PointerEvent) => {
      const deltaSec = (ev.clientX - originX) / pixelsPerSecond;
      if (mode === 'move') {
        let nextStart = Math.max(0, roundPrecision(origStart + deltaSec, 3));
        if (snapEnabled) {
          nextStart = snapTime(nextStart, targets, snapSec);
        }

        // Cross-track vertical dragging (e.g. V1 <-> V2, T1 <-> T2)
        let targetTrackId = clip.trackId;
        const hovered = document.elementsFromPoint(ev.clientX, ev.clientY);
        const laneEl = hovered.find((el) => (el as HTMLElement).dataset?.trackId) as
          | HTMLElement
          | undefined;
        if (laneEl) {
          const candId = laneEl.dataset.trackId;
          const candType = laneEl.dataset.trackType;
          const candLocked = laneEl.dataset.trackLocked === 'true';
          if (candId && candType === clip.type && !candLocked) {
            targetTrackId = candId;
          }
        }

        onMoveOrResizeClip(clip.id, nextStart, origDur, targetTrackId);
      } else if (mode === 'trim-right') {
        let nextEnd = Math.max(
          origStart + 0.25,
          roundPrecision(origStart + origDur + deltaSec, 3)
        );
        if (snapEnabled) {
          nextEnd = Math.max(origStart + 0.25, snapTime(nextEnd, targets, snapSec));
        }
        onMoveOrResizeClip(clip.id, origStart, roundPrecision(nextEnd - origStart, 3));
      } else if (mode === 'trim-left') {
        const origEnd = origStart + origDur;
        let nextStart = Math.min(
          origEnd - 0.25,
          Math.max(0, roundPrecision(origStart + deltaSec, 3))
        );
        if (snapEnabled) {
          nextStart = Math.min(origEnd - 0.25, snapTime(nextStart, targets, snapSec));
        }
        onMoveOrResizeClip(clip.id, nextStart, roundPrecision(origEnd - nextStart, 3));
      }
    };

    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  const hasDragType = (dt: DataTransfer, mime: string) =>
    Array.from(dt.types).includes(mime);

  // Multi-level SMPTE ruler ticks (major + minor sub-ticks)
  const rulerTicks = useMemo(() => {
    const majorStep = pixelsPerSecond >= 96 ? 1 : 2;
    const subCount = 4;
    const minorStep = majorStep / subCount;
    const ticks: Array<{ sec: number; isMajor: boolean }> = [];
    const steps = Math.ceil(visibleDuration / minorStep);
    for (let i = 0; i <= steps; i++) {
      const sec = roundPrecision(i * minorStep, 3);
      ticks.push({ sec, isMajor: i % subCount === 0 });
    }
    return ticks;
  }, [pixelsPerSecond, visibleDuration]);

  return (
    <section
      aria-label="Multi-Layer Timeline"
      style={{ height: collapsed ? '34px' : `${heightPx}px` }}
      className="shrink-0 flex flex-col border-t border-[#D4D4D4] dark:border-[#242424] bg-[#F2F2F2] dark:bg-[#161616] select-none"
    >
      {/* Timeline Toolbar */}
      <div className="h-[34px] shrink-0 px-3 flex items-center justify-between gap-2 border-b border-[#D8D8D8] dark:border-[#242424] bg-[#EAEAEA] dark:bg-[#161616]">
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={onSplitSelected}
            disabled={!selectedClipId}
            aria-label={t.splitAtPlayhead}
            title={`${t.splitAtPlayhead} (S)`}
            className="flex items-center gap-1 px-2 py-1 rounded-xs text-[11px] font-medium text-[#2A2A2A] dark:text-[#CCCCCC] hover:bg-[#DCDCDC] dark:hover:bg-[#252525] disabled:opacity-30 transition-colors whitespace-nowrap cursor-pointer"
          >
            <Scissors className="w-3.5 h-3.5" />
            <span className="hidden md:inline">{t.splitAtPlayhead}</span>
          </button>
          <button
            type="button"
            onClick={onDuplicateSelected}
            disabled={!selectedClipId}
            aria-label={t.duplicateClip}
            title={`${t.duplicateClip} (Ctrl+D)`}
            className="flex items-center gap-1 px-2 py-1 rounded-xs text-[11px] font-medium text-[#2A2A2A] dark:text-[#CCCCCC] hover:bg-[#DCDCDC] dark:hover:bg-[#252525] disabled:opacity-30 transition-colors whitespace-nowrap cursor-pointer"
          >
            <Copy className="w-3.5 h-3.5" />
            <span className="hidden lg:inline">{t.duplicateClip}</span>
          </button>
          <button
            type="button"
            onClick={onDeleteSelected}
            disabled={!selectedClipId}
            aria-label={t.deleteClip}
            title={`${t.deleteClip} (Del)`}
            className="flex items-center gap-1 px-2 py-1 rounded-xs text-[11px] font-medium text-[#2A2A2A] dark:text-[#CCCCCC] hover:bg-red-500/15 hover:text-red-600 dark:hover:text-red-400 disabled:opacity-30 transition-colors whitespace-nowrap cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span className="hidden lg:inline">{t.deleteClip}</span>
          </button>

          <span className="h-3.5 w-px bg-[#CFCFCF] dark:bg-[#2C2C2C] mx-1" aria-hidden="true" />

          <button
            type="button"
            onClick={onAddColorLayer}
            className="flex items-center gap-1 px-2 py-1 rounded-xs text-[11px] font-medium text-[#9C5C0E] dark:text-[#E59A3C] hover:bg-[#E59A3C]/15 transition-colors whitespace-nowrap cursor-pointer"
          >
            <Palette className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">+ LUT Layer</span>
          </button>

          <button
            type="button"
            onClick={onToggleSnap}
            aria-pressed={snapEnabled}
            aria-label={t.snapToggle}
            title={`${t.snapToggle} (N)`}
            className={`flex items-center gap-1 px-2 py-1 rounded-xs text-[11px] font-medium transition-colors whitespace-nowrap cursor-pointer ${
              snapEnabled
                ? 'bg-[#E59A3C]/15 text-[#9C5C0E] dark:text-[#E59A3C]'
                : 'text-[#666666] dark:text-[#8E8E8E] hover:text-[#111111] dark:hover:text-[#DCDCDC]'
            }`}
          >
            <Magnet className="w-3.5 h-3.5" />
            <span className="hidden md:inline">{t.snapToggle}</span>
          </button>
        </div>

        {/* Right Zoom + Collapse */}
        <div className="flex items-center gap-2 shrink-0">
          {!collapsed && (
            <div className="flex items-center gap-1">
              <button
                type="button"
                aria-label={t.zoomOut}
                title={`${t.zoomOut} (-)`}
                onClick={() => onZoomChange(Math.max(36, pixelsPerSecond - 16))}
                className="p-1 rounded text-[#666666] dark:text-[#8E8E8E] hover:text-[#111111] dark:hover:text-[#F0F0F0] cursor-pointer"
              >
                <ZoomOut className="w-3.5 h-3.5" />
              </button>
              <input
                type="range"
                aria-label="Timeline zoom"
                min={36}
                max={220}
                step={4}
                value={pixelsPerSecond}
                onChange={(e) => onZoomChange(Number.parseInt(e.target.value, 10))}
                className="w-20 nle-slider bg-[#CCCCCC] dark:bg-[#2C2C2C]"
              />
              <button
                type="button"
                aria-label={t.zoomIn}
                title={`${t.zoomIn} (+)`}
                onClick={() => onZoomChange(Math.min(220, pixelsPerSecond + 16))}
                className="p-1 rounded text-[#666666] dark:text-[#8E8E8E] hover:text-[#111111] dark:hover:text-[#F0F0F0] cursor-pointer"
              >
                <ZoomIn className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          <button
            type="button"
            onClick={onToggleCollapse}
            aria-label={collapsed ? t.expandTimeline : t.collapseTimeline}
            title={`${collapsed ? t.expandTimeline : t.collapseTimeline} (\\)`}
            className="p-1 rounded text-[#666666] dark:text-[#8E8E8E] hover:bg-[#DCDCDC] dark:hover:bg-[#252525] cursor-pointer"
          >
            {collapsed ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
          </button>
        </div>
      </div>

      {/* Multi-Track Body */}
      {!collapsed && (
        <div className="flex-1 min-h-0 flex overflow-hidden">
          {/* Track Headers Column (vertical scroll synced with clip lanes) */}
          <div className="w-40 shrink-0 border-r border-[#D6D6D6] dark:border-[#242424] bg-[#EBEBEB] dark:bg-[#151515] flex flex-col">
            <div className="h-6 shrink-0 px-2.5 flex items-center text-[10px] font-mono-tabular text-[#666666] dark:text-[#7E7E7E] border-b border-[#D6D6D6] dark:border-[#242424]">
              {t.timelineTitle}
            </div>
            <div ref={headersScrollRef} className="flex-1 overflow-y-hidden">
              {tracks.map((track) => (
                <div
                  key={track.id}
                  className={`px-2 flex items-center justify-between gap-1 border-b border-[#DCDCDC] dark:border-[#202020] ${
                    track.type === 'video' ? 'h-10' : 'h-8'
                  }`}
                >
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span
                      className={`text-[10px] font-mono-tabular font-semibold w-5 text-center shrink-0 ${
                        track.type === 'color'
                          ? 'text-[#B96F12] dark:text-[#E59A3C]'
                          : track.type === 'text'
                            ? 'text-[#2E7D5E] dark:text-[#66B293]'
                            : 'text-[#4B647A] dark:text-[#8DA7BE]'
                      }`}
                    >
                      {track.code}
                    </span>
                    <span className="text-[11px] font-medium text-[#2A2A2A] dark:text-[#C8C8C8] truncate">
                      {locale === 'id' ? track.nameId : track.nameEn}
                    </span>
                  </div>
                  <div className="flex items-center gap-0.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => onToggleTrackVisible(track.id)}
                      aria-label={`${t.toggleTrackVisibility} ${track.code}`}
                      className={`p-1 rounded transition-colors cursor-pointer ${
                        track.visible
                          ? 'text-[#555555] dark:text-[#8E8E8E] hover:text-[#111111] dark:hover:text-[#F0F0F0]'
                          : 'text-[#BBBBBB] dark:text-[#444444]'
                      }`}
                    >
                      {track.visible ? <Eye className="w-3 h-3" /> : <EyeOff className="w-3 h-3" />}
                    </button>
                    <button
                      type="button"
                      onClick={() => onToggleTrackLock(track.id)}
                      aria-label={`${t.toggleTrackLock} ${track.code}`}
                      className={`p-1 rounded transition-colors cursor-pointer ${
                        track.locked
                          ? 'text-[#E59A3C]'
                          : 'text-[#777777] dark:text-[#666666] hover:text-[#111111] dark:hover:text-[#F0F0F0]'
                      }`}
                    >
                      {track.locked ? <Lock className="w-3 h-3" /> : <Unlock className="w-3 h-3" />}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Scrollable Ruler & Clip Lanes */}
          <div
            ref={timelineScrollRef}
            data-testid="timeline-scroll-area"
            onScroll={handleLanesScroll}
            className="flex-1 overflow-x-auto overflow-y-auto relative bg-[#E5E5E5] dark:bg-[#101010]"
            onClick={() => {
              setContextMenu(null);
              onSelectClip(null);
            }}
          >
            <div style={{ width: `${timelineWidthPx}px` }} className="relative min-w-full">
              {/* Multi-Level SMPTE Time Ruler (sticky top while scrolling vertically) */}
              <div
                ref={rulerRef}
                data-testid="timeline-ruler"
                onPointerDown={handleRulerPointerDown}
                className="sticky top-0 z-10 h-6 relative border-b border-[#D4D4D4] dark:border-[#242424] bg-[#EFEFEF] dark:bg-[#171717] cursor-ew-resize"
              >
                {rulerTicks.map((tick) => (
                  <div
                    key={tick.sec}
                    style={{ left: `${tick.sec * pixelsPerSecond}px` }}
                    className="absolute top-0 bottom-0 flex flex-col justify-end pointer-events-none"
                  >
                    {tick.isMajor && (
                      <span className="text-[9px] font-mono-tabular text-[#666666] dark:text-[#888888] pl-1 leading-none mb-0.5">
                        {tick.sec}s
                      </span>
                    )}
                    <div
                      className={`w-px ${
                        tick.isMajor
                          ? 'h-2.5 bg-[#999999] dark:bg-[#555555]'
                          : 'h-1.5 bg-[#CCCCCC] dark:bg-[#2F2F2F]'
                      }`}
                    />
                  </div>
                ))}
              </div>

              {/* Track Lanes */}
              <div className="relative">
                {tracks.map((track) => {
                  const trackClips = clips.filter((c) => c.trackId === track.id);
                  const isLaneHighlighted = laneDropGuide?.trackId === track.id;

                  return (
                    <div
                      key={track.id}
                      data-testid={`timeline-lane-${track.id}`}
                      data-track-id={track.id}
                      data-track-type={track.type}
                      data-track-locked={track.locked ? 'true' : 'false'}
                      onDragOver={(e) => {
                        if (track.locked) return;
                        const dt = e.dataTransfer;
                        const acceptsVideo =
                          track.type === 'video' &&
                          (hasDragType(dt, 'application/x-rustcut-media') ||
                            hasDragType(dt, 'Files'));
                        const acceptsText =
                          track.type === 'text' &&
                          hasDragType(dt, 'application/x-rustcut-text-preset');
                        const acceptsLut =
                          track.type === 'color' &&
                          hasDragType(dt, 'application/x-rustcut-lut');

                        if (acceptsVideo || acceptsText || acceptsLut) {
                          e.preventDefault();
                          e.dataTransfer.dropEffect = 'copy';
                          const rect = e.currentTarget.getBoundingClientRect();
                          const rawTime = Math.max(0, (e.clientX - rect.left) / pixelsPerSecond);
                          const snapped = snapEnabled
                            ? snapTime(rawTime, getSnapTargets(), 10 / pixelsPerSecond)
                            : roundPrecision(rawTime, 2);
                          setLaneDropGuide({ trackId: track.id, timeSec: snapped });
                        }
                      }}
                      onDragLeave={() => {
                        if (laneDropGuide?.trackId === track.id) {
                          setLaneDropGuide(null);
                        }
                      }}
                      onDrop={(e) => {
                        if (track.locked) return;
                        const rect = e.currentTarget.getBoundingClientRect();
                        const rawTime = Math.max(0, (e.clientX - rect.left) / pixelsPerSecond);
                        const dropTime = snapEnabled
                          ? snapTime(rawTime, getSnapTargets(), 10 / pixelsPerSecond)
                          : roundPrecision(rawTime, 2);
                        setLaneDropGuide(null);

                        if (track.type === 'video') {
                          const mediaId = e.dataTransfer.getData('application/x-rustcut-media');
                          if (mediaId) {
                            e.preventDefault();
                            e.stopPropagation();
                            onDropMediaOnTrack(mediaId, dropTime, track.id);
                            return;
                          }
                          if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
                            e.preventDefault();
                            e.stopPropagation();
                            onDropLocalFilesOnTrack(e.dataTransfer.files, dropTime, track.id);
                            return;
                          }
                        } else if (track.type === 'text') {
                          const presetId = e.dataTransfer.getData(
                            'application/x-rustcut-text-preset'
                          );
                          if (presetId) {
                            e.preventDefault();
                            e.stopPropagation();
                            onDropTextPresetOnTrack(presetId, dropTime, track.id);
                            return;
                          }
                        } else if (track.type === 'color') {
                          const lutId = e.dataTransfer.getData('application/x-rustcut-lut');
                          if (lutId) {
                            e.preventDefault();
                            e.stopPropagation();
                            onDropLutOnTrack(lutId);
                          }
                        }
                      }}
                      className={`relative border-b border-[#D8D8D8] dark:border-[#1E1E1E] transition-colors ${
                        track.type === 'video' ? 'h-10' : 'h-8'
                      } ${!track.visible ? 'opacity-35' : ''} ${
                        isLaneHighlighted ? 'bg-[#E59A3C]/10' : ''
                      }`}
                    >
                      {/* Drop Insertion Time Indicator Line */}
                      {isLaneHighlighted && laneDropGuide && (
                        <div
                          style={{ left: `${laneDropGuide.timeSec * pixelsPerSecond}px` }}
                          className="absolute top-0 bottom-0 w-0.5 bg-[#E59A3C] pointer-events-none z-30"
                        />
                      )}

                      {trackClips.map((clip) => {
                        const leftPx = clip.startTime * pixelsPerSecond;
                        const widthPx = Math.max(30, clip.duration * pixelsPerSecond);
                        const isSelected = clip.id === selectedClipId;
                        const dropState =
                          clipDropHighlight?.clipId === clip.id ? clipDropHighlight.mode : null;
                        const asset = clip.mediaId ? mediaMap.get(clip.mediaId) : undefined;
                        const hasThumbStrip =
                          clip.type === 'video' && asset?.kind === 'image' && Boolean(asset.url);

                        const inRampW =
                          clip.transitionIn !== 'none' && clip.transitionInDuration > 0
                            ? Math.min(widthPx * 0.45, clip.transitionInDuration * pixelsPerSecond)
                            : 0;
                        const outRampW =
                          clip.transitionOut !== 'none' && clip.transitionOutDuration > 0
                            ? Math.min(widthPx * 0.45, clip.transitionOutDuration * pixelsPerSecond)
                            : 0;

                        const clipClass =
                          clip.type === 'color'
                            ? isSelected
                              ? 'bg-[#6E4D1F] text-[#FFF7EC] border-[#E59A3C]'
                              : 'bg-[#E8D5BA] dark:bg-[#3A2D1C] text-[#3B2609] dark:text-[#E5C59A] border-[#C9A878] dark:border-[#5C4426]'
                            : clip.type === 'text'
                              ? isSelected
                                ? 'bg-[#264E40] text-[#EFFCF6] border-[#E59A3C]'
                                : 'bg-[#CDE2DA] dark:bg-[#1E332B] text-[#143328] dark:text-[#B4D9C9] border-[#9BBFB0] dark:border-[#2E4F43]'
                              : isSelected
                                ? 'bg-[#2B3744] text-white border-[#E59A3C]'
                                : 'bg-[#CDD7E0] dark:bg-[#232B33] text-[#17212B] dark:text-[#D5DEE6] border-[#A7B5C2] dark:border-[#36424E]';

                        return (
                          <div
                            key={clip.id}
                            data-testid={`timeline-clip-${clip.id}`}
                            style={{ left: `${leftPx}px`, width: `${widthPx}px` }}
                            onPointerDown={(e) => startClipDrag(e, clip, 'move', track.locked)}
                            onClick={(e) => {
                              e.stopPropagation();
                              setContextMenu(null);
                              onSelectClip(clip.id);
                            }}
                            onContextMenu={(e) => {
                              e.preventDefault();
                              e.stopPropagation();
                              onSelectClip(clip.id);
                              setContextMenu({ clipId: clip.id, x: e.clientX, y: e.clientY });
                            }}
                            onDragOver={(e) => {
                              if (track.locked) return;
                              const dt = e.dataTransfer;
                              if (hasDragType(dt, 'application/x-rustcut-transition')) {
                                e.preventDefault();
                                e.stopPropagation();
                                const rect = e.currentTarget.getBoundingClientRect();
                                const isLeftHalf = e.clientX - rect.left < rect.width / 2;
                                setClipDropHighlight({
                                  clipId: clip.id,
                                  mode: isLeftHalf ? 'transition-in' : 'transition-out',
                                });
                                setLaneDropGuide(null);
                              } else if (
                                clip.type === 'video' &&
                                (hasDragType(dt, 'application/x-rustcut-media') ||
                                  hasDragType(dt, 'Files'))
                              ) {
                                e.preventDefault();
                                e.stopPropagation();
                                setClipDropHighlight({ clipId: clip.id, mode: 'replace' });
                                setLaneDropGuide(null);
                              } else if (
                                clip.type === 'color' &&
                                hasDragType(dt, 'application/x-rustcut-lut')
                              ) {
                                e.preventDefault();
                                e.stopPropagation();
                                setClipDropHighlight({ clipId: clip.id, mode: 'replace' });
                                setLaneDropGuide(null);
                              } else if (
                                (clip.type === 'video' || clip.type === 'color') &&
                                hasDragType(dt, 'application/x-rustcut-plugin')
                              ) {
                                e.preventDefault();
                                e.stopPropagation();
                                setClipDropHighlight({ clipId: clip.id, mode: 'plugin' });
                                setLaneDropGuide(null);
                              }
                            }}
                            onDragLeave={() => {
                              if (clipDropHighlight?.clipId === clip.id) {
                                setClipDropHighlight(null);
                              }
                            }}
                            onDrop={(e) => {
                              if (track.locked) return;
                              setClipDropHighlight(null);
                              setLaneDropGuide(null);

                              const transitionId = e.dataTransfer.getData(
                                'application/x-rustcut-transition'
                              );
                              if (transitionId) {
                                e.preventDefault();
                                e.stopPropagation();
                                const rect = e.currentTarget.getBoundingClientRect();
                                const side = e.clientX - rect.left < rect.width / 2 ? 'in' : 'out';
                                onDropTransitionOnClip(
                                  clip.id,
                                  side,
                                  transitionId as TransitionType
                                );
                                return;
                              }

                              const pluginId = e.dataTransfer.getData(
                                'application/x-rustcut-plugin'
                              );
                              if (pluginId && (clip.type === 'video' || clip.type === 'color')) {
                                e.preventDefault();
                                e.stopPropagation();
                                onDropPluginOnClip(clip.id, pluginId);
                                return;
                              }

                              const lutId = e.dataTransfer.getData('application/x-rustcut-lut');
                              if (lutId && clip.type === 'color') {
                                e.preventDefault();
                                e.stopPropagation();
                                onDropLutOnTrack(lutId);
                                return;
                              }

                              if (clip.type === 'video') {
                                const mediaId = e.dataTransfer.getData(
                                  'application/x-rustcut-media'
                                );
                                if (mediaId) {
                                  e.preventDefault();
                                  e.stopPropagation();
                                  onDropMediaOnClip(clip.id, mediaId);
                                  return;
                                }
                                if (e.dataTransfer.files?.[0]) {
                                  e.preventDefault();
                                  e.stopPropagation();
                                  onDropLocalFilesOnClip(clip.id, e.dataTransfer.files[0]);
                                }
                              }
                            }}
                            className={`absolute top-0.5 bottom-0.5 rounded-xs border overflow-hidden cursor-grab active:cursor-grabbing ${clipClass} ${
                              dropState === 'replace' || dropState === 'plugin'
                                ? 'ring-2 ring-[#E59A3C]'
                                : ''
                            }`}
                          >
                            {/* Transition Left/Right Drop Target Indicator */}
                            {dropState === 'transition-in' && (
                              <div className="absolute left-0 top-0 bottom-0 w-3 bg-[#E59A3C]/75 pointer-events-none z-30" />
                            )}
                            {dropState === 'transition-out' && (
                              <div className="absolute right-0 top-0 bottom-0 w-3 bg-[#E59A3C]/75 pointer-events-none z-30" />
                            )}

                            {/* Tiled Filmstrip Frame Thumbnails for Video Clips */}
                            {hasThumbStrip && asset && (
                              <div
                                aria-hidden="true"
                                className="absolute inset-0 opacity-65 dark:opacity-55 pointer-events-none"
                                style={{
                                  backgroundImage: `url("${asset.url}")`,
                                  backgroundRepeat: 'repeat-x',
                                  backgroundSize: 'auto 100%',
                                  backgroundPosition: 'left center',
                                }}
                              />
                            )}
                            {hasThumbStrip && (
                              <div
                                aria-hidden="true"
                                className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/20 to-black/35 pointer-events-none"
                              />
                            )}

                            {/* Visual Diagonal Transition In Ramp */}
                            {inRampW > 4 && (
                              <svg
                                aria-hidden="true"
                                style={{ width: `${inRampW}px` }}
                                className="absolute left-0 top-0 bottom-0 h-full pointer-events-none"
                                viewBox="0 0 100 100"
                                preserveAspectRatio="none"
                              >
                                <polygon
                                  points="0,100 100,0 0,0"
                                  fill="rgba(229, 154, 60, 0.28)"
                                />
                                <line
                                  x1="0"
                                  y1="100"
                                  x2="100"
                                  y2="0"
                                  stroke="rgba(229, 154, 60, 0.8)"
                                  strokeWidth="3"
                                />
                              </svg>
                            )}

                            {/* Visual Diagonal Transition Out Ramp */}
                            {outRampW > 4 && (
                              <svg
                                aria-hidden="true"
                                style={{ width: `${outRampW}px` }}
                                className="absolute right-0 top-0 bottom-0 h-full pointer-events-none"
                                viewBox="0 0 100 100"
                                preserveAspectRatio="none"
                              >
                                <polygon
                                  points="0,0 100,0 100,100"
                                  fill="rgba(229, 154, 60, 0.28)"
                                />
                                <line
                                  x1="0"
                                  y1="0"
                                  x2="100"
                                  y2="100"
                                  stroke="rgba(229, 154, 60, 0.8)"
                                  strokeWidth="3"
                                />
                              </svg>
                            )}

                            {/* Clip Label & Duration */}
                            <div className="relative z-10 h-full px-2 flex items-center justify-between gap-1">
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  onSelectClip(clip.id);
                                }}
                                className={`flex-1 text-left text-[10px] font-semibold truncate outline-none ${
                                  hasThumbStrip ? 'text-white drop-shadow-xs' : ''
                                }`}
                              >
                                {clip.name}
                              </button>
                              <span
                                className={`text-[9px] font-mono-tabular shrink-0 ${
                                  hasThumbStrip ? 'text-white/85' : 'opacity-75'
                                }`}
                              >
                                {clip.duration.toFixed(1)}s
                              </span>
                            </div>

                            {/* Left & Right Trim Handles */}
                            <div
                              onPointerDown={(e) =>
                                startClipDrag(e, clip, 'trim-left', track.locked)
                              }
                              className="absolute left-0 top-0 bottom-0 w-1.5 z-20 cursor-col-resize hover:bg-[#E59A3C]/70"
                            />
                            <div
                              onPointerDown={(e) =>
                                startClipDrag(e, clip, 'trim-right', track.locked)
                              }
                              className="absolute right-0 top-0 bottom-0 w-1.5 z-20 cursor-col-resize hover:bg-[#E59A3C]/70"
                            />
                          </div>
                        );
                      })}
                    </div>
                  );
                })}
              </div>

              {/* Studio Amber Playhead Needle & Cap */}
              <div
                style={{ transform: `translateX(${playheadPx}px)` }}
                className="absolute top-0 bottom-0 left-0 w-px bg-[#E59A3C] pointer-events-none z-20"
              >
                <div className="w-2.5 h-3 -ml-[4.5px] bg-[#E59A3C] rounded-b-xs" />
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Native Right-Click Context Menu */}
      {contextMenu && (
        <div
          role="menu"
          style={{ left: `${contextMenu.x}px`, top: `${contextMenu.y}px` }}
          onMouseDown={(e) => e.stopPropagation()}
          className="fixed z-50 w-44 py-1 rounded border border-[#CCCCCC] dark:border-[#303030] bg-[#F8F8F8] dark:bg-[#1C1C1C] shadow-2xl"
        >
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              setContextMenu(null);
              onSplitSelected();
            }}
            className="w-full flex items-center gap-2 px-3 py-1.5 text-xs text-[#222222] dark:text-[#DCDCDC] hover:bg-[#E5E5E5] dark:hover:bg-[#2A2A2A] cursor-pointer"
          >
            <Scissors className="w-3.5 h-3.5 text-[#777777]" />
            <span>{t.splitAtPlayhead}</span>
          </button>
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              setContextMenu(null);
              onDuplicateSelected();
            }}
            className="w-full flex items-center gap-2 px-3 py-1.5 text-xs text-[#222222] dark:text-[#DCDCDC] hover:bg-[#E5E5E5] dark:hover:bg-[#2A2A2A] cursor-pointer"
          >
            <Copy className="w-3.5 h-3.5 text-[#777777]" />
            <span>{t.duplicateClip}</span>
          </button>
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              const id = contextMenu.clipId;
              setContextMenu(null);
              onResetClipTransform(id);
            }}
            className="w-full flex items-center gap-2 px-3 py-1.5 text-xs text-[#222222] dark:text-[#DCDCDC] hover:bg-[#E5E5E5] dark:hover:bg-[#2A2A2A] cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5 text-[#777777]" />
            <span>{t.resetTransform}</span>
          </button>
          <div className="my-1 border-t border-[#DCDCDC] dark:border-[#2A2A2A]" />
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              setContextMenu(null);
              onDeleteSelected();
            }}
            className="w-full flex items-center gap-2 px-3 py-1.5 text-xs text-red-600 dark:text-red-400 hover:bg-red-500/15 cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>{t.deleteClip}</span>
          </button>
        </div>
      )}
    </section>
  );
};
