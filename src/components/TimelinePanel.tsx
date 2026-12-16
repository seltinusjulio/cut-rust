import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlignJustify,
  ArrowLeftToLine,
  BookmarkPlus,
  ChevronDown,
  ChevronUp,
  ClipboardCopy,
  ClipboardPaste,
  Copy,
  Eye,
  EyeOff,
  Film,
  Link2,
  Lock,
  Magnet,
  Maximize2,
  Music,
  Palette,
  Plus,
  RotateCcw,
  Scissors,
  Trash2,
  Type,
  Unlock,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import type {
  Clip,
  InOutRange,
  Locale,
  MediaAsset,
  TimelineMarker,
  Track,
  TrackType,
  TransitionType,
} from '../types/editor';
import type { Translations } from '../data/i18n';
import { clamp, roundPrecision, snapTime, stepFrame } from '../engine/timecode';
import {
  computeAnchoredTimelineZoom,
  computeZoomToFitPps,
  formatCompactTrackLabel,
} from '../engine/shortcuts';
import { DEFAULT_AUDIO_CONFIG, isTrackAudible } from '../engine/audioEngine';
import { canRemoveTrack, moveClipsByDelta } from '../engine/timelineEngine';

interface TimelinePanelProps {
  heightPx: number;
  pixelsPerSecond: number;
  onZoomChange: (pps: number) => void;
  fps: number;
  tracks: Track[];
  clips: Clip[];
  media: MediaAsset[];
  selectedClipIds: string[];
  markers: TimelineMarker[];
  inOutRange: InOutRange;
  hasClipboard: boolean;
  currentTime: number;
  totalDuration: number;
  snapEnabled: boolean;
  collapsed: boolean;
  locale: Locale;
  t: Translations;
  onSelectClips: (clipIds: string[]) => void;
  onSeek: (time: number) => void;
  onSplitSelected: () => void;
  onDuplicateSelected: () => void;
  onDeleteSelected: () => void;
  onRippleDeleteSelected: () => void;
  onCopySelected: () => void;
  onPasteAtPlayhead: () => void;
  onResetClipTransform: (clipId: string) => void;
  onToggleSnap: () => void;
  onToggleCollapse: () => void;
  onToggleTrackVisible: (trackId: string) => void;
  onToggleTrackLock: (trackId: string) => void;
  onToggleTrackMute: (trackId: string) => void;
  onToggleTrackSolo: (trackId: string) => void;
  onAddTrack: (type: TrackType) => void;
  onRemoveTrack: (trackId: string) => void;
  onAddMarker: () => void;
  onRemoveMarker: (markerId: string) => void;
  onSetInPoint: () => void;
  onSetOutPoint: () => void;
  onClearInOut: () => void;
  onMoveOrResizeClip: (
    clipId: string,
    startTime: number,
    duration: number,
    targetTrackId?: string
  ) => void;
  onBatchSetClipStartTimes: (startTimesById: Record<string, number>) => void;
  onDropMediaOnClip: (clipId: string, mediaId: string) => void;
  onDropMediaOnTrack: (mediaId: string, startTime: number, trackId: string) => void;
  onDropAudioOnClip: (clipId: string, mediaId: string) => void;
  onDropAudioOnTrack: (mediaId: string, startTime: number, trackId: string) => void;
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
  onDropNestedProjectOnTrack: (linkedProjectId: string, startTime: number, trackId: string) => void;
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

interface MarqueeBox {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

export const TimelinePanel: React.FC<TimelinePanelProps> = ({
  heightPx,
  pixelsPerSecond,
  onZoomChange,
  fps,
  tracks,
  clips,
  media,
  selectedClipIds,
  markers,
  inOutRange,
  hasClipboard,
  currentTime,
  totalDuration,
  snapEnabled,
  collapsed,
  locale,
  t,
  onSelectClips,
  onSeek,
  onSplitSelected,
  onDuplicateSelected,
  onDeleteSelected,
  onRippleDeleteSelected,
  onCopySelected,
  onPasteAtPlayhead,
  onResetClipTransform,
  onToggleSnap,
  onToggleCollapse,
  onToggleTrackVisible,
  onToggleTrackLock,
  onToggleTrackMute,
  onToggleTrackSolo,
  onAddTrack,
  onRemoveTrack,
  onAddMarker,
  onRemoveMarker,
  onSetInPoint,
  onSetOutPoint,
  onClearInOut,
  onMoveOrResizeClip,
  onBatchSetClipStartTimes,
  onDropMediaOnClip,
  onDropMediaOnTrack,
  onDropAudioOnClip,
  onDropAudioOnTrack,
  onDropLocalFilesOnClip,
  onDropLocalFilesOnTrack,
  onDropTextPresetOnTrack,
  onDropTransitionOnClip,
  onDropLutOnTrack,
  onDropPluginOnClip,
  onAddColorLayer,
  onDropNestedProjectOnTrack,
}) => {
  const [clipDropHighlight, setClipDropHighlight] = useState<ClipDropHighlight | null>(null);
  const [laneDropGuide, setLaneDropGuide] = useState<LaneDropGuide | null>(null);
  const [contextMenu, setContextMenu] = useState<ContextMenuState | null>(null);
  const [addTrackMenuOpen, setAddTrackMenuOpen] = useState(false);
  const [marqueeBox, setMarqueeBox] = useState<MarqueeBox | null>(null);
  const [compactTracks, setCompactTracks] = useState(true);

  const timelineScrollRef = useRef<HTMLDivElement>(null);
  const lanesContainerRef = useRef<HTMLDivElement>(null);
  const rulerRef = useRef<HTMLDivElement>(null);
  const headersScrollRef = useRef<HTMLDivElement>(null);
  const addTrackMenuRef = useRef<HTMLDivElement>(null);
  const suppressNextBackgroundClickRef = useRef(false);

  const selectedSet = useMemo(() => new Set(selectedClipIds), [selectedClipIds]);
  const hasSelection = selectedClipIds.length > 0;
  const mediaMap = useMemo(() => new Map(media.map((m) => [m.id, m])), [media]);
  const trackHasClips = useMemo(() => new Set(clips.map((c) => c.trackId)), [clips]);
  const lockedTrackIds = useMemo(
    () => new Set(tracks.filter((tr) => tr.locked).map((tr) => tr.id)),
    [tracks]
  );

  const getTrackRowHeightClass = (track: Track) => {
    const hasClips = trackHasClips.has(track.id);
    if (compactTracks) {
      if (track.type === 'video') return hasClips ? 'h-9' : 'h-6';
      if (track.type === 'audio') return 'h-8';
      return 'h-7';
    }
    if (track.type === 'video') return 'h-12';
    if (track.type === 'audio') return 'h-11';
    return 'h-9';
  };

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

  useEffect(() => {
    if (!addTrackMenuOpen) return;
    const close = (ev: MouseEvent) => {
      if (addTrackMenuRef.current && addTrackMenuRef.current.contains(ev.target as Node)) return;
      setAddTrackMenuOpen(false);
    };
    const onBlur = () => setAddTrackMenuOpen(false);
    window.addEventListener('mousedown', close);
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('mousedown', close);
      window.removeEventListener('blur', onBlur);
    };
  }, [addTrackMenuOpen]);

  const visibleDuration = Math.max(totalDuration + 4, 16);
  const timelineWidthPx = Math.round(visibleDuration * pixelsPerSecond);
  const playheadPx = currentTime * pixelsPerSecond;

  const hasInOut = inOutRange.inTime !== null || inOutRange.outTime !== null;
  const effectiveRangeStart = inOutRange.inTime ?? 0;
  const effectiveRangeEnd = inOutRange.outTime ?? totalDuration;
  const showRangeSpan = hasInOut && effectiveRangeEnd > effectiveRangeStart;

  const getSnapTargets = (excludeClipIds?: ReadonlySet<string>): number[] => {
    const targets: number[] = [0, currentTime];
    if (inOutRange.inTime !== null) targets.push(inOutRange.inTime);
    if (inOutRange.outTime !== null) targets.push(inOutRange.outTime);
    for (const m of markers) {
      targets.push(m.time);
    }
    for (const c of clips) {
      if (excludeClipIds?.has(c.id)) continue;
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
    if (e.button !== 0) return;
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

  const resolveClipClickSelection = (
    clip: Clip,
    modifiers: { ctrlKey: boolean; metaKey: boolean; shiftKey: boolean }
  ): string[] => {
    const isMod = modifiers.ctrlKey || modifiers.metaKey;
    if (isMod) {
      if (selectedSet.has(clip.id)) {
        return selectedClipIds.filter((id) => id !== clip.id);
      }
      return [...selectedClipIds, clip.id];
    }
    if (modifiers.shiftKey && selectedClipIds.length > 0) {
      const sorted = [...clips].sort((a, b) => a.startTime - b.startTime);
      const anchorId = selectedClipIds[selectedClipIds.length - 1];
      const anchorIdx = sorted.findIndex((c) => c.id === anchorId);
      const clickedIdx = sorted.findIndex((c) => c.id === clip.id);
      if (anchorIdx !== -1 && clickedIdx !== -1) {
        const low = Math.min(anchorIdx, clickedIdx);
        const high = Math.max(anchorIdx, clickedIdx);
        const rangeIds = sorted.slice(low, high + 1).map((c) => c.id);
        return Array.from(new Set([...selectedClipIds, ...rangeIds]));
      }
      return Array.from(new Set([...selectedClipIds, clip.id]));
    }
    return [clip.id];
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

    const isMod = e.ctrlKey || e.metaKey || e.shiftKey;
    let activeSelection = selectedClipIds;

    if (isMod) {
      activeSelection = resolveClipClickSelection(clip, {
        ctrlKey: e.ctrlKey,
        metaKey: e.metaKey,
        shiftKey: e.shiftKey,
      });
      onSelectClips(activeSelection);
      return;
    }

    const wasAlreadyInMultiSelect = selectedSet.has(clip.id) && selectedClipIds.length > 1;
    if (!wasAlreadyInMultiSelect) {
      activeSelection = [clip.id];
      onSelectClips(activeSelection);
    }

    if (trackLocked) return;

    const originX = e.clientX;
    const origStart = clip.startTime;
    const origDur = clip.duration;
    const isGroupMove = mode === 'move' && activeSelection.length > 1;
    const excludeSet = new Set(isGroupMove ? activeSelection : [clip.id]);
    const targets = getSnapTargets(excludeSet);
    const snapSec = 10 / pixelsPerSecond;
    const snapshotClips = clips;
    let didDrag = false;

    const onMove = (ev: PointerEvent) => {
      if (Math.abs(ev.clientX - originX) > 3) {
        didDrag = true;
      }
      const deltaSec = (ev.clientX - originX) / pixelsPerSecond;

      if (isGroupMove) {
        let candidateStart = Math.max(0, roundPrecision(origStart + deltaSec, 3));
        if (snapEnabled) {
          candidateStart = snapTime(candidateStart, targets, snapSec);
        }
        const snappedDelta = candidateStart - origStart;
        const movedClips = moveClipsByDelta(
          snapshotClips,
          activeSelection,
          snappedDelta,
          lockedTrackIds
        );
        const startTimesById: Record<string, number> = {};
        const selSet = new Set(activeSelection);
        for (const c of movedClips) {
          if (selSet.has(c.id)) {
            startTimesById[c.id] = c.startTime;
          }
        }
        onBatchSetClipStartTimes(startTimesById);
        return;
      }

      if (mode === 'move') {
        let nextStart = Math.max(0, roundPrecision(origStart + deltaSec, 3));
        if (snapEnabled) {
          nextStart = snapTime(nextStart, targets, snapSec);
        }

        // Cross-track vertical dragging (e.g. V1 <-> V2, T1 <-> T2, A1 <-> A2)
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
      if (wasAlreadyInMultiSelect && !didDrag) {
        onSelectClips([clip.id]);
      }
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  // Marquee Box Selection on empty lane background
  const handleLanesPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    const targetEl = e.target as HTMLElement;
    if (targetEl.closest('[data-clip-id]')) return;
    const lanesEl = lanesContainerRef.current;
    if (!lanesEl) return;

    const lanesRect = lanesEl.getBoundingClientRect();
    const startX = e.clientX - lanesRect.left;
    const startY = e.clientY - lanesRect.top;
    const additive = e.shiftKey || e.ctrlKey || e.metaKey;
    const baseSelection = additive ? selectedClipIds : [];
    let activeMarquee = false;

    const onMove = (ev: PointerEvent) => {
      const curX = ev.clientX - lanesRect.left;
      const curY = ev.clientY - lanesRect.top;
      if (!activeMarquee && Math.hypot(curX - startX, curY - startY) < 5) return;
      activeMarquee = true;
      suppressNextBackgroundClickRef.current = true;

      const x1 = Math.min(startX, curX);
      const y1 = Math.min(startY, curY);
      const x2 = Math.max(startX, curX);
      const y2 = Math.max(startY, curY);
      setMarqueeBox({ x1, y1, x2, y2 });

      const selRect = {
        left: lanesRect.left + x1,
        right: lanesRect.left + x2,
        top: lanesRect.top + y1,
        bottom: lanesRect.top + y2,
      };

      const hitIds: string[] = [];
      const clipNodes = lanesEl.querySelectorAll<HTMLElement>('[data-clip-id]');
      clipNodes.forEach((node) => {
        const r = node.getBoundingClientRect();
        const intersects =
          r.left < selRect.right &&
          r.right > selRect.left &&
          r.top < selRect.bottom &&
          r.bottom > selRect.top;
        if (intersects && node.dataset.clipId) {
          hitIds.push(node.dataset.clipId);
        }
      });

      onSelectClips(Array.from(new Set([...baseSelection, ...hitIds])));
    };

    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      setMarqueeBox(null);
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
      <div className="h-[34px] shrink-0 px-2.5 flex items-center justify-between gap-2 border-b border-[#D8D8D8] dark:border-[#242424] bg-[#EAEAEA] dark:bg-[#161616]">
        <div className="flex items-center gap-0.5 min-w-0">
          <button
            type="button"
            onClick={onSplitSelected}
            disabled={!hasSelection}
            aria-label={t.splitAtPlayhead}
            title={`${t.splitAtPlayhead} (S)`}
            className="flex items-center gap-1 px-1.5 py-1 rounded-xs text-[11px] font-medium text-[#2A2A2A] dark:text-[#CCCCCC] hover:bg-[#DCDCDC] dark:hover:bg-[#252525] disabled:opacity-30 transition-colors whitespace-nowrap cursor-pointer"
          >
            <Scissors className="w-3.5 h-3.5" />
            <span className="hidden lg:inline">{t.splitAtPlayhead}</span>
          </button>
          <button
            type="button"
            onClick={onDuplicateSelected}
            disabled={!hasSelection}
            aria-label={t.duplicateClip}
            title={`${t.duplicateClip} (Ctrl+D)`}
            className="flex items-center gap-1 px-1.5 py-1 rounded-xs text-[11px] font-medium text-[#2A2A2A] dark:text-[#CCCCCC] hover:bg-[#DCDCDC] dark:hover:bg-[#252525] disabled:opacity-30 transition-colors whitespace-nowrap cursor-pointer"
          >
            <Copy className="w-3.5 h-3.5" />
            <span className="hidden xl:inline">{t.duplicateClip}</span>
          </button>
          <button
            type="button"
            onClick={onDeleteSelected}
            disabled={!hasSelection}
            aria-label={t.deleteClip}
            title={`${t.deleteClip} (Del)`}
            className="flex items-center gap-1 px-1.5 py-1 rounded-xs text-[11px] font-medium text-[#2A2A2A] dark:text-[#CCCCCC] hover:bg-red-500/15 hover:text-red-600 dark:hover:text-red-400 disabled:opacity-30 transition-colors whitespace-nowrap cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span className="hidden xl:inline">{t.deleteClip}</span>
          </button>
          <button
            type="button"
            data-testid="btn-ripple-delete"
            onClick={onRippleDeleteSelected}
            disabled={!hasSelection}
            aria-label={t.rippleDelete}
            title={`${t.rippleDelete} (Shift+Del)`}
            className="flex items-center gap-1 px-1.5 py-1 rounded-xs text-[11px] font-medium text-[#2A2A2A] dark:text-[#CCCCCC] hover:bg-red-500/15 hover:text-red-600 dark:hover:text-red-400 disabled:opacity-30 transition-colors whitespace-nowrap cursor-pointer"
          >
            <ArrowLeftToLine className="w-3.5 h-3.5" />
            <span className="hidden lg:inline">{t.rippleDelete}</span>
          </button>

          <span className="h-3.5 w-px bg-[#CFCFCF] dark:bg-[#2C2C2C] mx-1 shrink-0" aria-hidden="true" />

          {/* + Track Dropdown */}
          <div ref={addTrackMenuRef} className="relative">
            <button
              type="button"
              data-testid="btn-add-track"
              aria-expanded={addTrackMenuOpen}
              aria-haspopup="menu"
              onClick={() => setAddTrackMenuOpen((v) => !v)}
              className="flex items-center gap-1 px-2 py-1 rounded-xs text-[11px] font-medium text-[#2A2A2A] dark:text-[#D5D5D5] hover:bg-[#DCDCDC] dark:hover:bg-[#252525] transition-colors whitespace-nowrap cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5 text-[#B96F12] dark:text-[#E59A3C]" />
              <span>Track</span>
            </button>
            {addTrackMenuOpen && (
              <div
                role="menu"
                data-testid="add-track-menu"
                className="absolute left-0 bottom-full mb-1 z-50 w-40 py-1 rounded border border-[#CCCCCC] dark:border-[#323232] bg-[#F8F8F8] dark:bg-[#1C1C1C] shadow-2xl"
              >
                <button
                  type="button"
                  role="menuitem"
                  data-testid="menu-add-track-video"
                  onClick={() => {
                    setAddTrackMenuOpen(false);
                    onAddTrack('video');
                  }}
                  className="w-full flex items-center gap-2 px-3 py-1.5 text-xs text-[#222222] dark:text-[#DCDCDC] hover:bg-[#E5E5E5] dark:hover:bg-[#2A2A2A] cursor-pointer"
                >
                  <Film className="w-3.5 h-3.5 text-[#4B647A] dark:text-[#8DA7BE]" />
                  <span>{t.addVideoTrack}</span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  data-testid="menu-add-track-text"
                  onClick={() => {
                    setAddTrackMenuOpen(false);
                    onAddTrack('text');
                  }}
                  className="w-full flex items-center gap-2 px-3 py-1.5 text-xs text-[#222222] dark:text-[#DCDCDC] hover:bg-[#E5E5E5] dark:hover:bg-[#2A2A2A] cursor-pointer"
                >
                  <Type className="w-3.5 h-3.5 text-[#2E7D5E] dark:text-[#66B293]" />
                  <span>{t.addTextTrack}</span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  data-testid="menu-add-track-audio"
                  onClick={() => {
                    setAddTrackMenuOpen(false);
                    onAddTrack('audio');
                  }}
                  className="w-full flex items-center gap-2 px-3 py-1.5 text-xs text-[#222222] dark:text-[#DCDCDC] hover:bg-[#E5E5E5] dark:hover:bg-[#2A2A2A] cursor-pointer"
                >
                  <Music className="w-3.5 h-3.5 text-[#247369] dark:text-[#4BB8AA]" />
                  <span>{t.addAudioTrack}</span>
                </button>
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={onAddColorLayer}
            title={t.addColorLayer}
            className="flex items-center gap-1 px-1.5 py-1 rounded-xs text-[11px] font-medium text-[#9C5C0E] dark:text-[#E59A3C] hover:bg-[#E59A3C]/15 transition-colors whitespace-nowrap cursor-pointer"
          >
            <Palette className="w-3.5 h-3.5" />
            <span className="hidden xl:inline">+ LUT</span>
          </button>

          <span className="h-3.5 w-px bg-[#CFCFCF] dark:bg-[#2C2C2C] mx-1 shrink-0" aria-hidden="true" />

          {/* Markers & In/Out Range Controls */}
          <button
            type="button"
            data-testid="btn-add-marker"
            onClick={onAddMarker}
            aria-label={t.addMarker}
            title={`${t.addMarker} (M)`}
            className="flex items-center gap-1 px-1.5 py-1 rounded-xs text-[11px] font-medium text-[#2A2A2A] dark:text-[#CCCCCC] hover:bg-[#DCDCDC] dark:hover:bg-[#252525] transition-colors whitespace-nowrap cursor-pointer"
          >
            <BookmarkPlus className="w-3.5 h-3.5 text-[#B96F12] dark:text-[#E59A3C]" />
            <span className="hidden lg:inline">{t.addMarker}</span>
          </button>

          <div
            role="group"
            aria-label={t.inOutRangeBadge}
            className="flex items-center rounded-xs border border-[#CFCFCF] dark:border-[#2C2C2C] overflow-hidden ml-0.5"
          >
            <button
              type="button"
              data-testid="btn-mark-in"
              onClick={onSetInPoint}
              aria-pressed={inOutRange.inTime !== null}
              aria-label={t.markIn}
              title={t.markIn}
              className={`px-1.5 py-0.5 text-[10px] font-mono-tabular font-semibold tracking-tight transition-colors cursor-pointer whitespace-nowrap ${
                inOutRange.inTime !== null
                  ? 'bg-[#E59A3C]/25 text-[#9C5C0E] dark:text-[#E59A3C]'
                  : 'text-[#555555] dark:text-[#9A9A9A] hover:bg-[#DCDCDC] dark:hover:bg-[#252525]'
              }`}
            >
              [ I
            </button>
            <button
              type="button"
              data-testid="btn-mark-out"
              onClick={onSetOutPoint}
              aria-pressed={inOutRange.outTime !== null}
              aria-label={t.markOut}
              title={t.markOut}
              className={`px-1.5 py-0.5 text-[10px] font-mono-tabular font-semibold tracking-tight border-l border-[#CFCFCF] dark:border-[#2C2C2C] transition-colors cursor-pointer whitespace-nowrap ${
                inOutRange.outTime !== null
                  ? 'bg-[#E59A3C]/25 text-[#9C5C0E] dark:text-[#E59A3C]'
                  : 'text-[#555555] dark:text-[#9A9A9A] hover:bg-[#DCDCDC] dark:hover:bg-[#252525]'
              }`}
            >
              O ]
            </button>
            {hasInOut && (
              <button
                type="button"
                data-testid="btn-clear-inout"
                onClick={onClearInOut}
                aria-label={t.clearInOut}
                title={t.clearInOut}
                className="px-1 py-0.5 border-l border-[#CFCFCF] dark:border-[#2C2C2C] text-[#666666] dark:text-[#999999] hover:text-red-500 hover:bg-red-500/10 transition-colors cursor-pointer"
              >
                <X className="w-3 h-3" />
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={onToggleSnap}
            aria-pressed={snapEnabled}
            aria-label={t.snapToggle}
            title={`${t.snapToggle} (N)`}
            className={`ml-0.5 flex items-center gap-1 px-1.5 py-1 rounded-xs text-[11px] font-medium transition-colors whitespace-nowrap cursor-pointer ${
              snapEnabled
                ? 'bg-[#E59A3C]/15 text-[#9C5C0E] dark:text-[#E59A3C]'
                : 'text-[#666666] dark:text-[#8E8E8E] hover:text-[#111111] dark:hover:text-[#DCDCDC]'
            }`}
          >
            <Magnet className="w-3.5 h-3.5" />
            <span className="hidden md:inline">{t.snapToggle}</span>
          </button>

          {/* Quiet Multi-Select Count */}
          {selectedClipIds.length > 1 && (
            <span
              data-testid="multi-select-count"
              className="ml-1.5 px-1.5 py-0.5 rounded-xs text-[10px] font-mono-tabular font-semibold bg-[#E59A3C]/20 text-[#9C5C0E] dark:text-[#E59A3C] whitespace-nowrap"
            >
              {selectedClipIds.length} {t.multiSelectCount}
            </span>
          )}
        </div>

        {/* Right Track Density + Zoom + Collapse */}
        <div className="flex items-center gap-2 shrink-0">
          {!collapsed && (
            <>
              <button
                type="button"
                data-testid="btn-toggle-track-density"
                aria-pressed={compactTracks}
                aria-label={
                  locale === 'id'
                    ? compactTracks
                      ? 'Ubah kepadatan trek ke Normal'
                      : 'Ubah kepadatan trek ke Ringkas'
                    : compactTracks
                      ? 'Switch track height to Normal'
                      : 'Switch track height to Compact'
                }
                title={
                  locale === 'id'
                    ? compactTracks
                      ? 'Tinggi Trek: Ringkas (klik untuk Normal)'
                      : 'Tinggi Trek: Normal (klik untuk Ringkas)'
                    : compactTracks
                      ? 'Track Density: Compact (click for Normal)'
                      : 'Track Density: Normal (click for Compact)'
                }
                onClick={() => setCompactTracks((v) => !v)}
                className={`flex items-center gap-1 px-1.5 py-0.5 rounded-xs text-[10px] font-medium transition-colors cursor-pointer ${
                  compactTracks
                    ? 'bg-[#E59A3C]/15 text-[#9C5C0E] dark:text-[#E59A3C]'
                    : 'text-[#666666] dark:text-[#8E8E8E] hover:bg-[#DCDCDC] dark:hover:bg-[#252525] hover:text-[#111111] dark:hover:text-[#F0F0F0]'
                }`}
              >
                <AlignJustify className="w-3 h-3" />
                <span className="hidden xl:inline">
                  {compactTracks
                    ? locale === 'id'
                      ? 'Ringkas'
                      : 'Compact'
                    : 'Normal'}
                </span>
              </button>

              <div className="flex items-center gap-1">
                <button
                  type="button"
                  data-testid="btn-timeline-zoom-fit"
                  aria-label={t.zoomToFit}
                  title={t.zoomToFit}
                  onClick={() => {
                    const viewportW = timelineScrollRef.current?.clientWidth ?? 900;
                    const nextPps = computeZoomToFitPps({
                      viewportWidthPx: viewportW,
                      totalDurationSec: totalDuration,
                    });
                    onZoomChange(nextPps);
                    if (timelineScrollRef.current) {
                      timelineScrollRef.current.scrollLeft = 0;
                    }
                  }}
                  className="flex items-center gap-1 px-1.5 py-0.5 rounded-xs text-[10px] font-medium text-[#555555] dark:text-[#969696] hover:bg-[#DCDCDC] dark:hover:bg-[#252525] hover:text-[#111111] dark:hover:text-[#F0F0F0] transition-colors whitespace-nowrap cursor-pointer"
                >
                  <Maximize2 className="w-3 h-3" />
                  <span className="hidden xl:inline">{t.zoomToFit}</span>
                </button>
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
                  data-testid="timeline-zoom-slider"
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
            </>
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
          <div className="w-[196px] shrink-0 border-r border-[#D6D6D6] dark:border-[#242424] bg-[#EBEBEB] dark:bg-[#151515] flex flex-col">
            <div className="h-7 shrink-0 px-2.5 flex items-center justify-between text-[10px] font-mono-tabular text-[#666666] dark:text-[#7E7E7E] border-b border-[#D6D6D6] dark:border-[#242424]">
              <span>{t.timelineTitle}</span>
              {showRangeSpan && (
                <span className="text-[9px] text-[#9C5C0E] dark:text-[#E59A3C]">
                  {effectiveRangeStart.toFixed(1)}–{effectiveRangeEnd.toFixed(1)}s
                </span>
              )}
            </div>
            <div ref={headersScrollRef} className="flex-1 overflow-y-hidden">
              {tracks.map((track) => {
                const isAudio = track.type === 'audio';
                const rowHeight = getTrackRowHeightClass(track);
                const removable = canRemoveTrack(tracks, track.id);
                return (
                  <div
                    key={track.id}
                    data-testid={`track-header-${track.id}`}
                    className={`group px-2 flex items-center justify-between gap-1 border-b border-[#DCDCDC] dark:border-[#202020] ${rowHeight}`}
                  >
                    <div className="flex items-center gap-1 min-w-0">
                      <span
                        className={`text-[10px] font-mono-tabular font-semibold w-5 text-center shrink-0 ${
                          track.type === 'color'
                            ? 'text-[#B96F12] dark:text-[#E59A3C]'
                            : track.type === 'text'
                              ? 'text-[#2E7D5E] dark:text-[#66B293]'
                              : isAudio
                                ? 'text-[#247369] dark:text-[#4BB8AA]'
                                : 'text-[#4B647A] dark:text-[#8DA7BE]'
                        }`}
                      >
                        {track.code}
                      </span>
                      <span
                        title={locale === 'id' ? track.nameId : track.nameEn}
                        className="text-[11px] font-medium text-[#2A2A2A] dark:text-[#C8C8C8] truncate"
                      >
                        {formatCompactTrackLabel(track, locale)}
                      </span>
                    </div>
                    <div className="flex items-center gap-0.5 shrink-0">
                      {isAudio ? (
                        <>
                          <button
                            type="button"
                            data-testid={`track-mute-${track.id}`}
                            aria-pressed={Boolean(track.muted)}
                            aria-label={`${t.toggleTrackMute} ${track.code}`}
                            title={`${t.toggleTrackMute} (${track.code})`}
                            onClick={() => onToggleTrackMute(track.id)}
                            className={`w-5 h-5 rounded-xs text-[10px] font-mono-tabular font-bold transition-colors cursor-pointer ${
                              track.muted
                                ? 'bg-red-600/85 text-white'
                                : 'text-[#555555] dark:text-[#8E8E8E] hover:bg-[#D8D8D8] dark:hover:bg-[#262626]'
                            }`}
                          >
                            M
                          </button>
                          <button
                            type="button"
                            data-testid={`track-solo-${track.id}`}
                            aria-pressed={Boolean(track.solo)}
                            aria-label={`${t.toggleTrackSolo} ${track.code}`}
                            title={`${t.toggleTrackSolo} (${track.code})`}
                            onClick={() => onToggleTrackSolo(track.id)}
                            className={`w-5 h-5 rounded-xs text-[10px] font-mono-tabular font-bold transition-colors cursor-pointer ${
                              track.solo
                                ? 'bg-[#E59A3C] text-[#111111]'
                                : 'text-[#555555] dark:text-[#8E8E8E] hover:bg-[#D8D8D8] dark:hover:bg-[#262626]'
                            }`}
                          >
                            S
                          </button>
                        </>
                      ) : (
                        <button
                          type="button"
                          onClick={() => onToggleTrackVisible(track.id)}
                          aria-label={`${t.toggleTrackVisibility} ${track.code}`}
                          className={`p-0.5 rounded transition-colors cursor-pointer ${
                            track.visible
                              ? 'text-[#555555] dark:text-[#8E8E8E] hover:text-[#111111] dark:hover:text-[#F0F0F0]'
                              : 'text-[#BBBBBB] dark:text-[#444444]'
                          }`}
                        >
                          {track.visible ? <Eye className="w-3 h-3" /> : <EyeOff className="w-3 h-3" />}
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => onToggleTrackLock(track.id)}
                        aria-label={`${t.toggleTrackLock} ${track.code}`}
                        className={`p-0.5 rounded transition-opacity cursor-pointer ${
                          track.locked
                            ? 'text-[#E59A3C] opacity-100'
                            : 'text-[#777777] dark:text-[#666666] opacity-45 group-hover:opacity-100 focus:opacity-100 hover:text-[#111111] dark:hover:text-[#F0F0F0]'
                        }`}
                      >
                        {track.locked ? <Lock className="w-3 h-3" /> : <Unlock className="w-3 h-3" />}
                      </button>
                      {removable && (
                        <button
                          type="button"
                          data-testid={`track-remove-${track.id}`}
                          aria-label={`${t.removeTrack} ${track.code}`}
                          title={`${t.removeTrack} ${track.code}`}
                          onClick={() => onRemoveTrack(track.id)}
                          className="p-0.5 rounded text-[#888888] dark:text-[#5E5E5E] opacity-0 group-hover:opacity-100 focus:opacity-100 hover:text-red-500 transition-opacity cursor-pointer"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Scrollable Ruler & Clip Lanes */}
          <div
            ref={timelineScrollRef}
            data-testid="timeline-scroll-area"
            onScroll={handleLanesScroll}
            className="flex-1 overflow-x-auto overflow-y-auto relative bg-[#E5E5E5] dark:bg-[#101010]"
            onClick={() => {
              if (suppressNextBackgroundClickRef.current) {
                suppressNextBackgroundClickRef.current = false;
                return;
              }
              setContextMenu(null);
              onSelectClips([]);
            }}
          >
            <div style={{ width: `${timelineWidthPx}px` }} className="relative min-w-full">
              {/* Multi-Level SMPTE Time Ruler (sticky top while scrolling vertically) */}
              <div
                ref={rulerRef}
                data-testid="timeline-ruler"
                onPointerDown={handleRulerPointerDown}
                className="sticky top-0 z-30 h-7 relative border-b border-[#D4D4D4] dark:border-[#242424] bg-[#EFEFEF] dark:bg-[#171717] cursor-ew-resize"
              >
                {/* In/Out Range Highlight Bar on Ruler */}
                {showRangeSpan && (
                  <div
                    data-testid="timeline-inout-bar"
                    style={{
                      left: `${effectiveRangeStart * pixelsPerSecond}px`,
                      width: `${Math.max(4, (effectiveRangeEnd - effectiveRangeStart) * pixelsPerSecond)}px`,
                    }}
                    className="absolute top-0 bottom-0 bg-[#E59A3C]/22 border-x-2 border-[#E59A3C] pointer-events-none z-10"
                  />
                )}
                {inOutRange.inTime !== null && !showRangeSpan && (
                  <div
                    data-testid="timeline-in-flag"
                    style={{ left: `${inOutRange.inTime * pixelsPerSecond}px` }}
                    className="absolute top-0 bottom-0 w-0.5 bg-[#E59A3C] pointer-events-none z-10"
                  />
                )}
                {inOutRange.outTime !== null && !showRangeSpan && (
                  <div
                    data-testid="timeline-out-flag"
                    style={{ left: `${inOutRange.outTime * pixelsPerSecond}px` }}
                    className="absolute top-0 bottom-0 w-0.5 bg-[#E59A3C] pointer-events-none z-10"
                  />
                )}

                {rulerTicks.map((tick) => (
                  <div
                    key={tick.sec}
                    style={{ left: `${tick.sec * pixelsPerSecond}px` }}
                    className="absolute top-0 bottom-0 flex flex-col justify-between pointer-events-none"
                  >
                    {tick.isMajor ? (
                      <span className="text-[9px] font-mono-tabular text-[#666666] dark:text-[#888888] pl-1 pt-0.5 leading-none">
                        {tick.sec}s
                      </span>
                    ) : (
                      <span />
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

                {/* Clickable Timeline Markers on Ruler (bottom strip so timestamps & playhead cap stay unobstructed) */}
                {markers.map((marker) => {
                  const colorClasses =
                    marker.color === 'teal'
                      ? 'bg-[#2F8F83] text-white'
                      : marker.color === 'rose'
                        ? 'bg-rose-500 text-white'
                        : marker.color === 'sky'
                          ? 'bg-sky-500 text-white'
                          : 'bg-[#2F8F83] text-white';
                  const markerLeftPx = Math.max(4, marker.time * pixelsPerSecond + 2);
                  return (
                    <button
                      key={marker.id}
                      type="button"
                      data-testid={`timeline-marker-${marker.id}`}
                      style={{ left: `${markerLeftPx}px` }}
                      title={`${marker.label} (${marker.time.toFixed(2)}s) — ${t.removeMarkerHint}`}
                      onPointerDown={(e) => {
                        e.stopPropagation();
                      }}
                      onClick={(e) => {
                        e.stopPropagation();
                        onSeek(marker.time);
                      }}
                      onContextMenu={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        onRemoveMarker(marker.id);
                      }}
                      className={`absolute bottom-0.5 z-20 px-1.5 h-3.5 rounded-xs border border-black/35 text-[8px] font-mono-tabular font-bold leading-none flex items-center shadow-xs hover:brightness-110 cursor-pointer ${colorClasses}`}
                    >
                      {marker.label}
                    </button>
                  );
                })}
              </div>

              {/* Track Lanes */}
              <div
                ref={lanesContainerRef}
                onPointerDown={handleLanesPointerDown}
                className="relative"
              >
                {/* In/Out Range Vertical Veil across Lanes */}
                {showRangeSpan && (
                  <div
                    aria-hidden="true"
                    style={{
                      left: `${effectiveRangeStart * pixelsPerSecond}px`,
                      width: `${Math.max(4, (effectiveRangeEnd - effectiveRangeStart) * pixelsPerSecond)}px`,
                    }}
                    className="absolute top-0 bottom-0 bg-[#E59A3C]/6 border-x border-[#E59A3C]/40 pointer-events-none z-10"
                  />
                )}

                {/* Marker Vertical Hairlines across Lanes */}
                {markers.map((marker) => (
                  <div
                    key={`line-${marker.id}`}
                    aria-hidden="true"
                    style={{ left: `${marker.time * pixelsPerSecond}px` }}
                    className="absolute top-0 bottom-0 w-px border-l border-dashed border-[#E59A3C]/35 pointer-events-none z-10"
                  />
                ))}

                {/* Marquee Box Selection Overlay */}
                {marqueeBox && (
                  <div
                    data-testid="timeline-marquee-box"
                    style={{
                      left: `${marqueeBox.x1}px`,
                      top: `${marqueeBox.y1}px`,
                      width: `${Math.max(1, marqueeBox.x2 - marqueeBox.x1)}px`,
                      height: `${Math.max(1, marqueeBox.y2 - marqueeBox.y1)}px`,
                    }}
                    className="absolute z-30 border border-[#E59A3C] bg-[#E59A3C]/15 pointer-events-none"
                  />
                )}

                {tracks.map((track) => {
                  const trackClips = clips.filter((c) => c.trackId === track.id);
                  const isLaneHighlighted = laneDropGuide?.trackId === track.id;
                  const isAudioTrack = track.type === 'audio';
                  const isTrackDimmed = isAudioTrack
                    ? !isTrackAudible(track, tracks)
                    : !track.visible;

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
                            hasDragType(dt, 'application/x-rustcut-nested-project') ||
                            hasDragType(dt, 'Files'));
                        const acceptsAudio =
                          track.type === 'audio' &&
                          (hasDragType(dt, 'application/x-rustcut-audio') ||
                            hasDragType(dt, 'Files'));
                        const acceptsText =
                          track.type === 'text' &&
                          hasDragType(dt, 'application/x-rustcut-text-preset');
                        const acceptsLut =
                          track.type === 'color' &&
                          hasDragType(dt, 'application/x-rustcut-lut');

                        if (acceptsVideo || acceptsAudio || acceptsText || acceptsLut) {
                          e.preventDefault();
                          e.dataTransfer.dropEffect = 'copy';
                          const rect = e.currentTarget.getBoundingClientRect();
                          const rawTime = Math.max(0, (e.clientX - rect.left) / pixelsPerSecond);
                          const snapped = snapEnabled
                            ? snapTime(rawTime, getSnapTargets(), 10 / pixelsPerSecond)
                            : roundPrecision(rawTime, 2);
                          setLaneDropGuide((prev) =>
                            prev && prev.trackId === track.id && prev.timeSec === snapped
                              ? prev
                              : { trackId: track.id, timeSec: snapped }
                          );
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
                          const nestedProjId = e.dataTransfer.getData(
                            'application/x-rustcut-nested-project'
                          );
                          if (nestedProjId) {
                            e.preventDefault();
                            e.stopPropagation();
                            onDropNestedProjectOnTrack(nestedProjId, dropTime, track.id);
                            return;
                          }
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
                        } else if (track.type === 'audio') {
                          const audioId = e.dataTransfer.getData('application/x-rustcut-audio');
                          if (audioId) {
                            e.preventDefault();
                            e.stopPropagation();
                            onDropAudioOnTrack(audioId, dropTime, track.id);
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
                      className={`relative border-b border-[#D8D8D8] dark:border-[#1E1E1E] transition-colors ${getTrackRowHeightClass(
                        track
                      )} ${isTrackDimmed ? 'opacity-35' : ''} ${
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
                        const isSelected = selectedSet.has(clip.id);
                        const dropState =
                          clipDropHighlight?.clipId === clip.id ? clipDropHighlight.mode : null;
                        const asset = clip.mediaId ? mediaMap.get(clip.mediaId) : undefined;
                        const isNestedClip = Boolean(clip.linkedProjectId);
                        const thumbUrl =
                          asset?.kind === 'image' ? asset.url : asset?.posterUrl;
                        const hasThumbStrip =
                          !isNestedClip &&
                          clip.type === 'video' &&
                          Boolean(thumbUrl);
                        const isAudioClip = clip.type === 'audio';
                        const audioCfg = isAudioClip ? (clip.audio ?? DEFAULT_AUDIO_CONFIG) : null;
                        const waveformPeaks = isAudioClip ? asset?.waveformPeaks : undefined;

                        const inRampW =
                          isAudioClip && audioCfg
                            ? audioCfg.fadeIn > 0.01
                              ? Math.min(widthPx * 0.45, audioCfg.fadeIn * pixelsPerSecond)
                              : 0
                            : clip.transitionIn !== 'none' && clip.transitionInDuration > 0
                              ? Math.min(widthPx * 0.45, clip.transitionInDuration * pixelsPerSecond)
                              : 0;
                        const outRampW =
                          isAudioClip && audioCfg
                            ? audioCfg.fadeOut > 0.01
                              ? Math.min(widthPx * 0.45, audioCfg.fadeOut * pixelsPerSecond)
                              : 0
                            : clip.transitionOut !== 'none' && clip.transitionOutDuration > 0
                              ? Math.min(widthPx * 0.45, clip.transitionOutDuration * pixelsPerSecond)
                              : 0;

                        const clipClass =
                          clip.type === 'color'
                            ? isSelected
                              ? 'bg-[#DFC092] dark:bg-[#6E4D1F] text-[#351F04] dark:text-[#FFF7EC] border-[#C47C1A] dark:border-[#E59A3C] ring-1 ring-[#E59A3C]/70'
                              : 'bg-[#EFE0C8] dark:bg-[#3A2D1C] text-[#4A2E0B] dark:text-[#E5C59A] border-[#CFAF82] dark:border-[#5C4426]'
                            : clip.type === 'text'
                              ? isSelected
                                ? 'bg-[#264E40] text-[#EFFCF6] border-[#E59A3C] ring-1 ring-[#E59A3C]/70'
                                : 'bg-[#CDE2DA] dark:bg-[#1E332B] text-[#143328] dark:text-[#B4D9C9] border-[#9BBFB0] dark:border-[#2E4F43]'
                              : isAudioClip
                                ? isSelected
                                  ? 'bg-[#1D4F49] text-[#ECFFFD] border-[#E59A3C] ring-1 ring-[#E59A3C]/70'
                                  : 'bg-[#CBE5E1] dark:bg-[#173633] text-[#10332F] dark:text-[#A6DED7] border-[#8EC0B9] dark:border-[#255550]'
                                : isNestedClip
                                  ? isSelected
                                    ? 'bg-[#28385A] text-[#F2F6FF] border-[#E59A3C] ring-1 ring-[#E59A3C]/75'
                                    : 'bg-[#CFD9EE] dark:bg-[#1E2942] text-[#16223A] dark:text-[#D1DFFC] border-[#8BA3D4] dark:border-[#49659E]'
                                  : isSelected
                                    ? 'bg-[#2B3744] text-white border-[#E59A3C] ring-1 ring-[#E59A3C]/70'
                                    : 'bg-[#CDD7E0] dark:bg-[#232B33] text-[#17212B] dark:text-[#D5DEE6] border-[#A7B5C2] dark:border-[#36424E]';

                        return (
                          <div
                            key={clip.id}
                            data-clip-id={clip.id}
                            data-nested={isNestedClip ? 'true' : 'false'}
                            data-duration={clip.duration.toFixed(2)}
                            data-selected={isSelected ? 'true' : 'false'}
                            data-start-time={clip.startTime}
                            data-testid={`timeline-clip-${clip.id}`}
                            style={{ left: `${leftPx}px`, width: `${widthPx}px` }}
                            onPointerDown={(e) => startClipDrag(e, clip, 'move', track.locked)}
                            onClick={(e) => {
                              e.stopPropagation();
                              setContextMenu(null);
                            }}
                            onContextMenu={(e) => {
                              e.preventDefault();
                              e.stopPropagation();
                              if (!selectedSet.has(clip.id)) {
                                onSelectClips([clip.id]);
                              }
                              setContextMenu({ clipId: clip.id, x: e.clientX, y: e.clientY });
                            }}
                            onDragOver={(e) => {
                              if (track.locked) return;
                              const dt = e.dataTransfer;
                              if (
                                !isAudioClip &&
                                hasDragType(dt, 'application/x-rustcut-transition')
                              ) {
                                e.preventDefault();
                                e.stopPropagation();
                                const rect = e.currentTarget.getBoundingClientRect();
                                const isLeftHalf = e.clientX - rect.left < rect.width / 2;
                                const nextMode = isLeftHalf ? 'transition-in' : 'transition-out';
                                setClipDropHighlight((prev) =>
                                  prev && prev.clipId === clip.id && prev.mode === nextMode
                                    ? prev
                                    : { clipId: clip.id, mode: nextMode }
                                );
                                setLaneDropGuide((prev) => (prev === null ? prev : null));
                              } else if (
                                clip.type === 'video' &&
                                (hasDragType(dt, 'application/x-rustcut-media') ||
                                  hasDragType(dt, 'Files'))
                              ) {
                                e.preventDefault();
                                e.stopPropagation();
                                setClipDropHighlight((prev) =>
                                  prev && prev.clipId === clip.id && prev.mode === 'replace'
                                    ? prev
                                    : { clipId: clip.id, mode: 'replace' }
                                );
                                setLaneDropGuide((prev) => (prev === null ? prev : null));
                              } else if (
                                clip.type === 'audio' &&
                                (hasDragType(dt, 'application/x-rustcut-audio') ||
                                  hasDragType(dt, 'Files'))
                              ) {
                                e.preventDefault();
                                e.stopPropagation();
                                setClipDropHighlight((prev) =>
                                  prev && prev.clipId === clip.id && prev.mode === 'replace'
                                    ? prev
                                    : { clipId: clip.id, mode: 'replace' }
                                );
                                setLaneDropGuide((prev) => (prev === null ? prev : null));
                              } else if (
                                clip.type === 'color' &&
                                hasDragType(dt, 'application/x-rustcut-lut')
                              ) {
                                e.preventDefault();
                                e.stopPropagation();
                                setClipDropHighlight((prev) =>
                                  prev && prev.clipId === clip.id && prev.mode === 'replace'
                                    ? prev
                                    : { clipId: clip.id, mode: 'replace' }
                                );
                                setLaneDropGuide((prev) => (prev === null ? prev : null));
                              } else if (
                                (clip.type === 'video' || clip.type === 'color') &&
                                hasDragType(dt, 'application/x-rustcut-plugin')
                              ) {
                                e.preventDefault();
                                e.stopPropagation();
                                setClipDropHighlight((prev) =>
                                  prev && prev.clipId === clip.id && prev.mode === 'plugin'
                                    ? prev
                                    : { clipId: clip.id, mode: 'plugin' }
                                );
                                setLaneDropGuide((prev) => (prev === null ? prev : null));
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
                              if (transitionId && !isAudioClip) {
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

                              if (clip.type === 'audio') {
                                const audioId = e.dataTransfer.getData(
                                  'application/x-rustcut-audio'
                                );
                                if (audioId) {
                                  e.preventDefault();
                                  e.stopPropagation();
                                  onDropAudioOnClip(clip.id, audioId);
                                  return;
                                }
                                if (e.dataTransfer.files?.[0]) {
                                  e.preventDefault();
                                  e.stopPropagation();
                                  onDropLocalFilesOnClip(clip.id, e.dataTransfer.files[0]);
                                  return;
                                }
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
                            } ${audioCfg?.muted ? 'opacity-50' : ''}`}
                          >
                            {/* Transition Left/Right Drop Target Indicator */}
                            {dropState === 'transition-in' && (
                              <div className="absolute left-0 top-0 bottom-0 w-3 bg-[#E59A3C]/75 pointer-events-none z-30" />
                            )}
                            {dropState === 'transition-out' && (
                              <div className="absolute right-0 top-0 bottom-0 w-3 bg-[#E59A3C]/75 pointer-events-none z-30" />
                            )}

                            {/* Tiled Filmstrip Frame Thumbnails for Video Clips */}
                            {hasThumbStrip && thumbUrl && (
                              <div
                                aria-hidden="true"
                                className="absolute inset-0 opacity-65 dark:opacity-55 pointer-events-none"
                                style={{
                                  backgroundImage: `url("${thumbUrl}")`,
                                  backgroundRepeat: 'repeat-x',
                                  backgroundSize: 'auto 100%',
                                  backgroundPosition: 'left center',
                                }}
                              />
                            )}
                            {hasThumbStrip && (
                              <div
                                aria-hidden="true"
                                className="absolute inset-0 bg-gradient-to-b from-black/75 via-black/45 to-black/70 pointer-events-none"
                              />
                            )}

                            {/* Audio Clip Waveform Peak Bars */}
                            {isAudioClip && waveformPeaks && waveformPeaks.length > 0 && (
                              <svg
                                aria-hidden="true"
                                data-testid={`audio-waveform-${clip.id}`}
                                className="absolute inset-0 w-full h-full pointer-events-none opacity-65"
                                viewBox={`0 0 ${waveformPeaks.length} 40`}
                                preserveAspectRatio="none"
                              >
                                {waveformPeaks.map((peak, idx) => {
                                  const gainScale = audioCfg?.muted
                                    ? 0.08
                                    : clamp((audioCfg?.volume ?? 100) / 100, 0.05, 1.35);
                                  const h = Math.max(2, Math.min(34, peak * 30 * gainScale));
                                  const y = 38 - h;
                                  return (
                                    <rect
                                      key={idx}
                                      x={idx + 0.15}
                                      y={y}
                                      width={0.68}
                                      height={h}
                                      fill={
                                        isSelected
                                          ? 'rgba(130, 232, 220, 0.72)'
                                          : 'rgba(47, 143, 131, 0.78)'
                                      }
                                    />
                                  );
                                })}
                              </svg>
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
                            <div className="relative z-10 h-full px-2 flex items-center justify-between gap-1.5 pointer-events-none">
                              {isNestedClip && (
                                <span className="inline-flex items-center gap-0.5 px-1 py-0.5 rounded-[2px] text-[8px] font-mono-tabular font-bold bg-[#4663A1]/35 text-[#1B2B4B] dark:text-[#C5D8FF] border border-[#5B7BC0]/55 shrink-0">
                                  <Link2 className="w-2.5 h-2.5" />
                                  {t.nestedBadge}
                                </span>
                              )}
                              <span
                                className={`flex-1 text-left text-[10px] font-semibold truncate ${
                                  hasThumbStrip
                                    ? 'text-white [text-shadow:0_1px_2px_rgba(0,0,0,0.9)]'
                                    : ''
                                }`}
                              >
                                {clip.name}
                              </span>
                              <span
                                className={`text-[9px] font-mono-tabular shrink-0 ${
                                  hasThumbStrip
                                    ? 'text-white/95 [text-shadow:0_1px_2px_rgba(0,0,0,0.9)]'
                                    : 'opacity-75'
                                }`}
                              >
                                {isAudioClip && audioCfg
                                  ? `${audioCfg.muted ? 'MUTE' : `${audioCfg.volume}%`} · ${clip.duration.toFixed(1)}s`
                                  : `${clip.duration.toFixed(1)}s`}
                              </span>
                            </div>

                            {/* Keyframe Diamond Markers on Clip */}
                            {clip.keyframes && clip.keyframes.length > 0 && (
                              <div className="absolute left-0 right-0 bottom-0.5 h-2.5 z-20 pointer-events-none">
                                {clip.keyframes.map((kf) => {
                                  const kfPx = clamp(
                                    kf.time * pixelsPerSecond,
                                    5,
                                    Math.max(5, widthPx - 5)
                                  );
                                  const isAtPlayhead =
                                    Math.abs(currentTime - (clip.startTime + kf.time)) <= 0.05;
                                  return (
                                    <button
                                      key={kf.id}
                                      type="button"
                                      data-testid={`clip-kf-diamond-${kf.id}`}
                                      aria-label={`Keyframe ${kf.time.toFixed(2)}s`}
                                      title={`Keyframe @ ${kf.time.toFixed(2)}s (S:${kf.scale}%)`}
                                      style={{ left: `${kfPx}px` }}
                                      onPointerDown={(e) => e.stopPropagation()}
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        onSelectClips([clip.id]);
                                        onSeek(roundPrecision(clip.startTime + kf.time, 3));
                                      }}
                                      className={`absolute top-1/2 -translate-x-1/2 -translate-y-1/2 w-2 h-2 rotate-45 border pointer-events-auto cursor-pointer transition-transform hover:scale-125 ${
                                        isAtPlayhead
                                          ? 'bg-[#FFE08A] border-[#111111]'
                                          : 'bg-[#E59A3C] border-[#111111]/90'
                                      }`}
                                    />
                                  );
                                })}
                              </div>
                            )}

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
                className="absolute top-0 bottom-0 left-0 w-px bg-[#E59A3C] pointer-events-none z-40"
              >
                <div className="w-2 h-2.5 -ml-[3.5px] bg-[#E59A3C] rounded-b-xs" />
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
          className="fixed z-50 w-52 py-1 rounded border border-[#CCCCCC] dark:border-[#303030] bg-[#F8F8F8] dark:bg-[#1C1C1C] shadow-2xl"
        >
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              setContextMenu(null);
              onSplitSelected();
            }}
            className="w-full flex items-center justify-between px-3 py-1.5 text-xs text-[#222222] dark:text-[#DCDCDC] hover:bg-[#E5E5E5] dark:hover:bg-[#2A2A2A] cursor-pointer"
          >
            <span className="flex items-center gap-2">
              <Scissors className="w-3.5 h-3.5 text-[#777777]" />
              <span>{t.splitAtPlayhead}</span>
            </span>
            <span className="text-[10px] font-mono-tabular text-[#888888]">S</span>
          </button>
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              setContextMenu(null);
              onCopySelected();
            }}
            className="w-full flex items-center justify-between px-3 py-1.5 text-xs text-[#222222] dark:text-[#DCDCDC] hover:bg-[#E5E5E5] dark:hover:bg-[#2A2A2A] cursor-pointer"
          >
            <span className="flex items-center gap-2">
              <ClipboardCopy className="w-3.5 h-3.5 text-[#777777]" />
              <span>{t.copyClips}</span>
            </span>
            <span className="text-[10px] font-mono-tabular text-[#888888]">Ctrl+C</span>
          </button>
          <button
            type="button"
            role="menuitem"
            disabled={!hasClipboard}
            onClick={() => {
              setContextMenu(null);
              onPasteAtPlayhead();
            }}
            className="w-full flex items-center justify-between px-3 py-1.5 text-xs text-[#222222] dark:text-[#DCDCDC] hover:bg-[#E5E5E5] dark:hover:bg-[#2A2A2A] disabled:opacity-35 cursor-pointer"
          >
            <span className="flex items-center gap-2">
              <ClipboardPaste className="w-3.5 h-3.5 text-[#777777]" />
              <span>{t.pasteClips}</span>
            </span>
            <span className="text-[10px] font-mono-tabular text-[#888888]">Ctrl+V</span>
          </button>
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              setContextMenu(null);
              onDuplicateSelected();
            }}
            className="w-full flex items-center justify-between px-3 py-1.5 text-xs text-[#222222] dark:text-[#DCDCDC] hover:bg-[#E5E5E5] dark:hover:bg-[#2A2A2A] cursor-pointer"
          >
            <span className="flex items-center gap-2">
              <Copy className="w-3.5 h-3.5 text-[#777777]" />
              <span>{t.duplicateClip}</span>
            </span>
            <span className="text-[10px] font-mono-tabular text-[#888888]">Ctrl+D</span>
          </button>
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              const id = contextMenu.clipId;
              setContextMenu(null);
              onResetClipTransform(id);
            }}
            className="w-full flex items-center justify-between px-3 py-1.5 text-xs text-[#222222] dark:text-[#DCDCDC] hover:bg-[#E5E5E5] dark:hover:bg-[#2A2A2A] cursor-pointer"
          >
            <span className="flex items-center gap-2">
              <RotateCcw className="w-3.5 h-3.5 text-[#777777]" />
              <span>{t.resetTransform}</span>
            </span>
            <span className="text-[10px] font-mono-tabular text-[#888888]">Shift+R</span>
          </button>
          <div className="my-1 border-t border-[#DCDCDC] dark:border-[#2A2A2A]" />
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              setContextMenu(null);
              onRippleDeleteSelected();
            }}
            className="w-full flex items-center justify-between px-3 py-1.5 text-xs text-red-600 dark:text-red-400 hover:bg-red-500/15 cursor-pointer"
          >
            <span className="flex items-center gap-2">
              <ArrowLeftToLine className="w-3.5 h-3.5" />
              <span>{t.rippleDelete}</span>
            </span>
            <span className="text-[10px] font-mono-tabular opacity-75">Shift+Del</span>
          </button>
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              setContextMenu(null);
              onDeleteSelected();
            }}
            className="w-full flex items-center justify-between px-3 py-1.5 text-xs text-red-600 dark:text-red-400 hover:bg-red-500/15 cursor-pointer"
          >
            <span className="flex items-center gap-2">
              <Trash2 className="w-3.5 h-3.5" />
              <span>{t.deleteClip}</span>
            </span>
            <span className="text-[10px] font-mono-tabular opacity-75">Del</span>
          </button>
        </div>
      )}
    </section>
  );
};
