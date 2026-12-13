import React, { useEffect, useRef, useState } from 'react';
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Diamond,
  Link2,
  Lock,
  Puzzle,
  RefreshCw,
  RotateCcw,
  Settings,
  Trash2,
  Upload,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import type {
  AudioClipConfig,
  BlendMode,
  Clip,
  ClipSemanticRole,
  ColorGradeConfig,
  CropConfig,
  EasingType,
  RcPlugin,
  Locale,
  MediaAsset,
  ProjectDocument,
  TextAnimationType,
  TransformConfig,
  TransitionType,
} from '../types/editor';
import type { Translations } from '../data/i18n';
import {
  DEFAULT_COLOR_GRADE,
  DEFAULT_TRANSFORM,
  RESOLUTION_PRESETS,
  TRANSITION_PRESETS,
} from '../data/presets';
import { BUILTIN_LUTS } from '../engine/lutParser';
import { clamp, formatTimecode, roundPrecision } from '../engine/timecode';
import { computeWheelNumericStep } from '../engine/shortcuts';
import {
  DEFAULT_AUDIO_CONFIG,
  formatDb,
  volumePercentToDb,
} from '../engine/audioEngine';
import {
  BLEND_MODE_OPTIONS,
  DEFAULT_CROP,
  evaluateTransformAtLocalTime,
  findAdjacentKeyframeTime,
  hasActiveCrop,
  hasKeyframeAtTime,
  normalizeCrop,
  removeKeyframeAtTime,
  upsertKeyframe,
} from '../engine/keyframeEngine';
import { getProjectContentDuration, resolveLinkedProject } from '../engine/nestedProjectEngine';
import { CLIP_SEMANTIC_ROLES } from '../engine/agentEngine';

export interface RgbHistogramData {
  r: number[];
  g: number[];
  b: number[];
}

interface PrecisionInspectorProps {
  widthPx: number;
  project: ProjectDocument;
  totalDuration: number;
  selectedClip: Clip | null;
  currentTime: number;
  media: MediaAsset[];
  plugins: RcPlugin[];
  linkedProjects: ReadonlyMap<string, ProjectDocument>;
  histogram: RgbHistogramData | null;
  locale: Locale;
  t: Translations;
  onSeek: (time: number) => void;
  onUpdateClip: (clipId: string, updater: (clip: Clip) => Clip) => void;
  onReplaceClipWithLocalFile: (clipId: string, file: File) => void;
  onImportCubeLut: (file: File) => void;
  onOpenSettings: () => void;
  onSyncLinkedClipDuration: (clipId: string) => void;
  onTogglePluginOnSelectedClip: (pluginId: string) => void;
}

/** Collapsible NLE Inspector Section with Quiet Summary Readout */
interface InspectorSectionProps {
  title: string;
  isOpen: boolean;
  onToggle: () => void;
  summary?: string;
  actions?: React.ReactNode;
  testId?: string;
  divider?: boolean;
  titleClassName?: string;
  children: React.ReactNode;
}

const InspectorSection: React.FC<InspectorSectionProps> = ({
  title,
  isOpen,
  onToggle,
  summary,
  actions,
  testId,
  divider = true,
  titleClassName = 'text-[#555555] dark:text-[#969696]',
  children,
}) => (
  <div
    data-testid={testId}
    className={divider ? 'pb-3 border-b border-[#DCDCDC] dark:border-[#262626]' : ''}
  >
    <div className="flex items-center justify-between gap-1.5 min-h-[20px]">
      <button
        type="button"
        aria-expanded={isOpen}
        onClick={onToggle}
        className="flex items-center gap-1 min-w-0 flex-1 text-left group cursor-pointer py-0.5"
      >
        {isOpen ? (
          <ChevronDown className="w-3 h-3 text-[#777777] group-hover:text-[#111111] dark:group-hover:text-[#E59A3C] shrink-0" />
        ) : (
          <ChevronRight className="w-3 h-3 text-[#777777] group-hover:text-[#111111] dark:group-hover:text-[#E59A3C] shrink-0" />
        )}
        <span
          className={`text-[10px] font-semibold truncate transition-colors group-hover:text-[#111111] dark:group-hover:text-[#EFEFEF] ${titleClassName}`}
        >
          {title}
        </span>
      </button>

      {!isOpen && summary && (
        <span className="text-[10px] font-mono-tabular text-[#777777] dark:text-[#7E7E7E] truncate max-w-[125px] shrink-0">
          {summary}
        </span>
      )}

      {isOpen && actions && (
        <div className="flex items-center gap-1 shrink-0">{actions}</div>
      )}
    </div>

    {isOpen && <div className="pt-2 space-y-2">{children}</div>}
  </div>
);

/** Native NLE Scrubbable Value Field: drag horizontally on label or box to scrub, click to type */
interface ScrubFieldProps {
  id: string;
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  unit?: string;
  sensitivity?: number;
  onChange: (val: number) => void;
}

const ScrubField: React.FC<ScrubFieldProps> = ({
  id,
  label,
  value,
  min,
  max,
  step,
  unit = '',
  sensitivity = 0.6,
  onChange,
}) => {
  const handleScrubDown = (e: React.PointerEvent) => {
    e.preventDefault();
    const startX = e.clientX;
    const startVal = value;

    const onMove = (ev: PointerEvent) => {
      const dx = ev.clientX - startX;
      const mult = ev.shiftKey ? 0.2 : 1;
      const delta = dx * step * sensitivity * mult;
      const next = roundPrecision(clamp(startVal + delta, min, max), step < 0.1 ? 2 : 1);
      onChange(next);
    };
    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  const boxRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = boxRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      const inputEl = el.querySelector('input');
      const isFocused = document.activeElement === inputEl;
      if (!isFocused && !e.shiftKey && !e.altKey) return;
      e.preventDefault();
      const next = computeWheelNumericStep({
        currentValue: value,
        deltaY: e.deltaY,
        step,
        min,
        max,
        shiftKey: e.shiftKey,
        altKey: e.altKey,
      });
      onChange(next);
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, [value, step, min, max, onChange]);

  return (
    <div
      ref={boxRef}
      className="group/scrub flex items-center justify-between gap-1 px-1.5 py-1 rounded-xs bg-white dark:bg-[#131313] border border-[#D4D4D4] dark:border-[#2A2A2A] hover:border-[#BDBDBD] dark:hover:border-[#3A3A3A] focus-within:border-[#E59A3C] overflow-hidden transition-colors"
    >
      <label
        htmlFor={id}
        onPointerDown={handleScrubDown}
        title="Seret kiri/kanan atau Shift+Scroll untuk scrub nilai · Drag left/right or Shift+Scroll"
        className="text-[10px] font-medium text-[#666666] dark:text-[#888888] border-b border-dotted border-[#A8A8A8]/55 dark:border-[#555555]/70 group-hover/scrub:border-[#B96F12] dark:group-hover/scrub:border-[#E59A3C] group-hover/scrub:text-[#B96F12] dark:group-hover/scrub:text-[#E59A3C] cursor-ew-resize select-none truncate transition-colors"
      >
        {label}
      </label>
      <div className="flex items-center gap-0.5 shrink-0">
        <input
          id={id}
          type="number"
          value={value}
          min={min}
          max={max}
          step={step}
          onChange={(e) => {
            const parsed = Number.parseFloat(e.target.value);
            if (Number.isFinite(parsed)) {
              onChange(roundPrecision(clamp(parsed, min, max), 2));
            }
          }}
          className="w-11 text-right text-[11px] font-mono-tabular bg-transparent text-[#161616] dark:text-[#EAEAEA] outline-none"
        />
        {unit && <span className="text-[9px] text-[#888888] shrink-0">{unit}</span>}
      </div>
    </div>
  );
};

/** Interactive DaVinci-style Color Wheel */
interface ColorWheelProps {
  label: string;
  xVal: number; // -100..100
  yVal: number; // -100..100
  onChange: (x: number, y: number) => void;
}

const ColorWheel: React.FC<ColorWheelProps> = ({ label, xVal, yVal, onChange }) => {
  const wheelRef = useRef<HTMLDivElement>(null);

  const updateFromPointer = (clientX: number, clientY: number) => {
    const el = wheelRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const radius = rect.width / 2 - 4;
    let dx = (clientX - cx) / radius;
    let dy = (clientY - cy) / radius;
    const dist = Math.hypot(dx, dy);
    if (dist > 1) {
      dx /= dist;
      dy /= dist;
    }
    onChange(Math.round(dx * 100), Math.round(-dy * 100));
  };

  const handlePointerDown = (e: React.PointerEvent) => {
    e.preventDefault();
    updateFromPointer(e.clientX, e.clientY);
    const onMove = (ev: PointerEvent) => updateFromPointer(ev.clientX, ev.clientY);
    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  useEffect(() => {
    const el = wheelRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      const isFocused = document.activeElement === el;
      if (!isFocused && !e.shiftKey && !e.altKey) return;
      e.preventDefault();
      const delta = (e.deltaY < 0 ? 1 : -1) * (e.shiftKey ? 2 : 5);
      onChange(xVal, clamp(yVal + delta, -100, 100));
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, [xVal, yVal, onChange]);

  const dotX = 50 + clamp(xVal, -100, 100) * 0.42;
  const dotY = 50 - clamp(yVal, -100, 100) * 0.42;

  return (
    <div className="flex flex-col items-center gap-1">
      <div
        ref={wheelRef}
        role="slider"
        aria-label={label}
        aria-valuenow={xVal}
        tabIndex={0}
        onPointerDown={handlePointerDown}
        onDoubleClick={() => onChange(0, 0)}
        title={`${label} (double-click to reset, Shift+Scroll for master level)`}
        className="relative w-16 h-16 rounded-full cursor-crosshair border border-[#404040]"
        style={{
          background:
            'radial-gradient(circle, rgba(24,24,24,0.88) 0%, rgba(24,24,24,0.25) 68%, rgba(24,24,24,0.9) 100%), conic-gradient(#e05a47, #e5a93c, #5cb85c, #3da5d9, #7d68d6, #d95284, #e05a47)',
        }}
      >
        <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
          <div className="w-full h-px bg-white/15" />
        </div>
        <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
          <div className="h-full w-px bg-white/15" />
        </div>
        <div
          style={{ left: `${dotX}%`, top: `${dotY}%` }}
          className="absolute w-2.5 h-2.5 -ml-[5px] -mt-[5px] rounded-full bg-white border border-black shadow-xs pointer-events-none"
        />
      </div>
      <span className="text-[10px] font-medium text-[#666666] dark:text-[#969696]">{label}</span>
    </div>
  );
};

/** Real-Time RGB Histogram Scope */
const RgbHistogramScope: React.FC<{ data: RgbHistogramData | null; title: string }> = ({
  data,
  title,
}) => {
  const buildPath = (bins: number[]) => {
    if (!bins.length) return '';
    const w = 240;
    const h = 58;
    const step = w / (bins.length - 1);
    const points = bins.map(
      (v, i) => `${(i * step).toFixed(1)},${(h - clamp(v, 0, 1) * (h - 4)).toFixed(1)}`
    );
    return `M 0,${h} L ${points.join(' L ')} L ${w},${h} Z`;
  };

  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between text-[10px] text-[#777777] dark:text-[#868686]">
        <span className="font-semibold">{title}</span>
        <span className="font-mono-tabular">Rec.709</span>
      </div>
      <div className="h-16 rounded-xs bg-[#0D0D0D] border border-[#2A2A2A] overflow-hidden p-1">
        <svg viewBox="0 0 240 58" preserveAspectRatio="none" className="w-full h-full">
          <line x1="60" y1="0" x2="60" y2="58" stroke="#222222" strokeWidth="1" />
          <line x1="120" y1="0" x2="120" y2="58" stroke="#222222" strokeWidth="1" />
          <line x1="180" y1="0" x2="180" y2="58" stroke="#222222" strokeWidth="1" />
          {data && (
            <>
              <path
                d={buildPath(data.r)}
                fill="rgba(239, 68, 68, 0.35)"
                stroke="rgba(248, 113, 113, 0.85)"
                strokeWidth="1"
              />
              <path
                d={buildPath(data.g)}
                fill="rgba(34, 197, 94, 0.30)"
                stroke="rgba(74, 222, 128, 0.85)"
                strokeWidth="1"
              />
              <path
                d={buildPath(data.b)}
                fill="rgba(59, 130, 246, 0.35)"
                stroke="rgba(96, 165, 250, 0.85)"
                strokeWidth="1"
              />
            </>
          )}
        </svg>
      </div>
    </div>
  );
};

export const PrecisionInspector: React.FC<PrecisionInspectorProps> = ({
  widthPx,
  project,
  totalDuration,
  selectedClip,
  currentTime,
  media,
  plugins,
  linkedProjects,
  histogram,
  locale,
  t,
  onSeek,
  onUpdateClip,
  onReplaceClipWithLocalFile,
  onImportCubeLut,
  onOpenSettings,
  onSyncLinkedClipDuration,
  onTogglePluginOnSelectedClip,
}) => {
  const replaceVideoRef = useRef<HTMLInputElement>(null);
  const replaceAudioRef = useRef<HTMLInputElement>(null);
  const cubeFileRef = useRef<HTMLInputElement>(null);

  // Collapsible accordion state per section (auto-resets smartly when switching clips)
  const [transformOpen, setTransformOpen] = useState(true);
  const [cropOpen, setCropOpen] = useState(false);
  const [timingOpen, setTimingOpen] = useState(true);
  const [transitionsOpen, setTransitionsOpen] = useState(false);
  const [pluginsOpen, setPluginsOpen] = useState(true);
  const [tagsOpen, setTagsOpen] = useState(false);

  const selectedClipId = selectedClip?.id ?? null;
  useEffect(() => {
    if (!selectedClip) return;
    setTransformOpen(true);
    setTimingOpen(true);
    setCropOpen(Boolean(selectedClip.crop && hasActiveCrop(normalizeCrop(selectedClip.crop))));
    setTransitionsOpen(
      selectedClip.transitionIn !== 'none' || selectedClip.transitionOut !== 'none'
    );
    setPluginsOpen(selectedClip.activePluginIds.length > 0);
    setTagsOpen(false);
  }, [selectedClipId]);

  const clipLocalTime = selectedClip
    ? roundPrecision(clamp(currentTime - selectedClip.startTime, 0, selectedClip.duration), 3)
    : 0;

  const liveTransform: TransformConfig = selectedClip
    ? evaluateTransformAtLocalTime(selectedClip.transform, selectedClip.keyframes, clipLocalTime)
    : DEFAULT_TRANSFORM;

  const activeKeyframe = selectedClip
    ? hasKeyframeAtTime(selectedClip.keyframes, clipLocalTime)
    : null;
  const prevKeyframeLocalTime = selectedClip
    ? findAdjacentKeyframeTime(selectedClip.keyframes, clipLocalTime, 'prev')
    : null;
  const nextKeyframeLocalTime = selectedClip
    ? findAdjacentKeyframeTime(selectedClip.keyframes, clipLocalTime, 'next')
    : null;

  const patchTransform = (patch: Partial<TransformConfig>) => {
    if (!selectedClip) return;
    onUpdateClip(selectedClip.id, (clip) => {
      const hasAnimatedField =
        patch.x !== undefined ||
        patch.y !== undefined ||
        patch.scale !== undefined ||
        patch.rotation !== undefined ||
        patch.opacity !== undefined;

      if (hasAnimatedField && clip.keyframes && clip.keyframes.length > 0) {
        const localT = clamp(currentTime - clip.startTime, 0, clip.duration);
        const evaluated = evaluateTransformAtLocalTime(clip.transform, clip.keyframes, localT);
        const merged = { ...evaluated, ...patch };
        return {
          ...clip,
          transform: {
            ...clip.transform,
            ...(patch.flipH !== undefined ? { flipH: patch.flipH } : {}),
            ...(patch.flipV !== undefined ? { flipV: patch.flipV } : {}),
          },
          keyframes: upsertKeyframe(
            clip.keyframes,
            localT,
            {
              x: merged.x,
              y: merged.y,
              scale: merged.scale,
              rotation: merged.rotation,
              opacity: merged.opacity,
            },
            clip.transitionEasing,
            clip.duration
          ),
        };
      }

      return {
        ...clip,
        transform: { ...clip.transform, ...patch },
      };
    });
  };

  const handleResetTransform = () => {
    if (!selectedClip) return;
    onUpdateClip(selectedClip.id, (clip) => ({
      ...clip,
      transform: { ...DEFAULT_TRANSFORM },
      keyframes: undefined,
    }));
  };

  const handleToggleKeyframe = () => {
    if (!selectedClip) return;
    onUpdateClip(selectedClip.id, (clip) => {
      const localT = clamp(currentTime - clip.startTime, 0, clip.duration);
      if (hasKeyframeAtTime(clip.keyframes, localT)) {
        const remaining = removeKeyframeAtTime(clip.keyframes, localT);
        return {
          ...clip,
          keyframes: remaining.length > 0 ? remaining : undefined,
        };
      }
      const currentEval = evaluateTransformAtLocalTime(clip.transform, clip.keyframes, localT);
      return {
        ...clip,
        keyframes: upsertKeyframe(
          clip.keyframes,
          localT,
          {
            x: currentEval.x,
            y: currentEval.y,
            scale: currentEval.scale,
            rotation: currentEval.rotation,
            opacity: currentEval.opacity,
          },
          clip.transitionEasing,
          clip.duration
        ),
      };
    });
  };

  const handleClearKeyframes = () => {
    if (!selectedClip) return;
    onUpdateClip(selectedClip.id, (clip) => {
      const localT = clamp(currentTime - clip.startTime, 0, clip.duration);
      const currentEval = evaluateTransformAtLocalTime(clip.transform, clip.keyframes, localT);
      return {
        ...clip,
        transform: { ...currentEval },
        keyframes: undefined,
      };
    });
  };

  const patchCrop = (patch: Partial<CropConfig>) => {
    if (!selectedClip || selectedClip.type !== 'video') return;
    onUpdateClip(selectedClip.id, (clip) => {
      const next = normalizeCrop({ ...(clip.crop ?? DEFAULT_CROP), ...patch });
      return {
        ...clip,
        crop: hasActiveCrop(next) ? next : undefined,
      };
    });
  };

  const patchColorGrade = (patch: Partial<ColorGradeConfig>) => {
    if (!selectedClip || !selectedClip.colorGrade) return;
    onUpdateClip(selectedClip.id, (clip) => ({
      ...clip,
      colorGrade: { ...(clip.colorGrade ?? DEFAULT_COLOR_GRADE), ...patch },
    }));
  };

  const patchAudio = (patch: Partial<AudioClipConfig>) => {
    if (!selectedClip || selectedClip.type !== 'audio') return;
    onUpdateClip(selectedClip.id, (clip) => ({
      ...clip,
      audio: { ...(clip.audio ?? DEFAULT_AUDIO_CONFIG), ...patch },
    }));
  };

  const videoMediaAssets = media.filter((m) => m.kind !== 'audio');
  const audioMediaAssets = media.filter((m) => m.kind === 'audio');
  const enabledTransitionPlugins = plugins.filter(
    (p) => p.enabled && p.category === 'transition'
  );
  const activeClipPlugins = selectedClip
    ? plugins.filter((p) => selectedClip.activePluginIds.includes(p.id))
    : [];

  const getClipTypeBadge = (clip: Clip): string => {
    if (clip.linkedProjectId) return t.nestedBadge;
    if (locale === 'id') {
      switch (clip.type) {
        case 'video':
          return 'VIDEO';
        case 'text':
          return 'TEKS';
        case 'color':
          return 'WARNA';
        case 'audio':
          return 'AUDIO';
      }
    }
    return clip.type.toUpperCase();
  };

  const getTransitionShortName = (trId: TransitionType): string => {
    if (trId === 'none') return locale === 'id' ? 'Tidak Ada' : 'None';
    const builtIn = TRANSITION_PRESETS.find((tr) => tr.id === trId);
    if (builtIn) return locale === 'id' ? builtIn.nameId : builtIn.nameEn;
    if (trId.startsWith('plugin:')) {
      const pid = trId.slice(7);
      return plugins.find((p) => p.id === pid)?.name ?? pid;
    }
    return trId;
  };

  const getRoleSummary = (role?: ClipSemanticRole): string => {
    if (!role) return t.semanticRoleNone;
    const found = CLIP_SEMANTIC_ROLES.find((r) => r.value === role);
    return found ? (locale === 'id' ? found.labelId : found.labelEn) : role;
  };

  // Determine whether the selected audio clip sits on the A1 dialogue trigger track
  const selectedTrack = selectedClip
    ? project.tracks.find((tr) => tr.id === selectedClip.trackId)
    : null;
  const isPrimaryVoiceTrack = Boolean(
    selectedClip?.type === 'audio' &&
      (selectedTrack?.code === 'A1' || selectedClip.trackId === 'track-a1')
  );

  // Project summary info for empty inspector state
  const activeResSpec =
    RESOLUTION_PRESETS.find((r) => r.id === project.settings.resolutionId) ?? RESOLUTION_PRESETS[0];
  const primaryColorClip = project.clips.find((c) => c.type === 'color' && c.colorGrade);
  const activeLutName = (() => {
    if (!primaryColorClip?.colorGrade) return locale === 'id' ? 'Tidak ada' : 'None';
    if (primaryColorClip.colorGrade.lutId === 'custom') {
      return primaryColorClip.colorGrade.customLutName ?? 'Custom .cube';
    }
    return (
      BUILTIN_LUTS.find((l) => l.id === primaryColorClip.colorGrade?.lutId)?.name ??
      primaryColorClip.colorGrade.lutId
    );
  })();

  const endTimeVal = selectedClip
    ? roundPrecision(selectedClip.startTime + selectedClip.duration, 2)
    : 0;

  return (
    <aside
      aria-label="Precision Inspector Panel"
      style={{ width: `${widthPx}px` }}
      className="shrink-0 bg-[#F4F4F4] dark:bg-[#181818] flex flex-col overflow-hidden select-none"
    >
      <input
        ref={replaceVideoRef}
        type="file"
        accept="video/*,image/*"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f && selectedClip) onReplaceClipWithLocalFile(selectedClip.id, f);
          e.target.value = '';
        }}
      />
      <input
        ref={replaceAudioRef}
        type="file"
        accept="audio/*"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f && selectedClip) onReplaceClipWithLocalFile(selectedClip.id, f);
          e.target.value = '';
        }}
      />
      <input
        ref={cubeFileRef}
        type="file"
        accept=".cube"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) onImportCubeLut(f);
          e.target.value = '';
        }}
      />

      <div className="h-8 shrink-0 px-3 flex items-center justify-between gap-2 border-b border-[#DADADA] dark:border-[#242424] bg-[#EAEAEA] dark:bg-[#141414]">
        {selectedClip ? (
          <input
            type="text"
            data-testid="inspector-clip-name-input"
            aria-label={t.clipNameLabel}
            title={selectedClip.name}
            value={selectedClip.name}
            onChange={(e) =>
              onUpdateClip(selectedClip.id, (clip) => ({
                ...clip,
                name: e.target.value,
              }))
            }
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === 'Escape') {
                (e.currentTarget as HTMLInputElement).blur();
              }
            }}
            className="flex-1 min-w-0 bg-transparent text-[11px] font-semibold text-[#1A1A1A] dark:text-[#E2E2E2] px-1 -ml-1 py-0.5 rounded-xs border border-transparent hover:border-[#CCCCCC] dark:hover:border-[#323232] focus:border-[#E59A3C] focus:bg-white dark:focus:bg-[#1E1E1E] outline-none truncate"
          />
        ) : (
          <h2 className="text-[11px] font-semibold text-[#1A1A1A] dark:text-[#E2E2E2] truncate">
            {t.inspectorTitle}
          </h2>
        )}
        <span className="text-[9px] font-mono-tabular text-[#777777] uppercase shrink-0">
          {selectedClip ? getClipTypeBadge(selectedClip) : '—'}
        </span>
      </div>

      <div className="flex-1 overflow-y-auto p-3 space-y-3">
        {!selectedClip ? (
          /* Rich Project Summary Empty State */
          <div data-testid="inspector-project-summary" className="space-y-3">
            <div className="rounded border border-[#D4D4D4] dark:border-[#2A2A2A] bg-white dark:bg-[#1B1B1B] p-3 space-y-2.5">
              <div>
                <div className="text-[10px] font-semibold text-[#777777] dark:text-[#8A8A8A]">
                  {t.projectSummaryTitle}
                </div>
                <div className="text-xs font-semibold text-[#161616] dark:text-[#EFEFEF] mt-0.5 truncate">
                  {project.name}
                </div>
              </div>

              <div className="space-y-1.5 pt-1 border-t border-[#E6E6E6] dark:border-[#262626] text-[11px]">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[#666666] dark:text-[#8E8E8E]">{t.resolutionLabel}</span>
                  <span className="font-mono-tabular text-[#1A1A1A] dark:text-[#E2E2E2]">
                    {activeResSpec.width}×{activeResSpec.height} · {project.settings.fps}fps
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[#666666] dark:text-[#8E8E8E]">
                    {t.projectSummaryDuration}
                  </span>
                  <span className="font-mono-tabular text-[#1A1A1A] dark:text-[#E2E2E2]">
                    {formatTimecode(totalDuration, project.settings.fps)}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[#666666] dark:text-[#8E8E8E]">
                    {t.projectSummaryClips} / {t.projectSummaryTracks}
                  </span>
                  <span className="font-mono-tabular text-[#1A1A1A] dark:text-[#E2E2E2]">
                    {project.clips.length} / {project.tracks.length}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[#666666] dark:text-[#8E8E8E] shrink-0">
                    {t.projectSummaryLut}
                  </span>
                  <span className="text-[#1A1A1A] dark:text-[#E2E2E2] truncate">
                    {activeLutName}
                  </span>
                </div>
              </div>

              <button
                type="button"
                onClick={onOpenSettings}
                className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-xs text-[11px] font-medium border border-[#CCCCCC] dark:border-[#323232] bg-[#F4F4F4] dark:bg-[#222222] text-[#2A2A2A] dark:text-[#DDDDDD] hover:border-[#E59A3C] cursor-pointer"
              >
                <Settings className="w-3.5 h-3.5" />
                <span>{t.openSettingsBtn}</span>
              </button>
            </div>

            <p className="text-[11px] text-[#666666] dark:text-[#868686] leading-relaxed px-0.5">
              {t.openProjectSettingsHint}
            </p>
          </div>
        ) : (
          <>
            {/* NESTED / LINKED PROJECT (LIVE LINK) CARD */}
            {selectedClip.type === 'video' && selectedClip.linkedProjectId && (() => {
              const linkedDoc = resolveLinkedProject(selectedClip, linkedProjects);
              const liveDur = linkedDoc
                ? getProjectContentDuration(linkedDoc.clips)
                : (selectedClip.linkedSourceDuration ?? selectedClip.duration);
              const linkedGain = selectedClip.linkedAudioGain ?? 100;
              const linkedMuted = Boolean(selectedClip.linkedAudioMuted);

              return (
                <div
                  data-testid="inspector-nested-section"
                  className="space-y-2.5 pb-3 border-b border-[#DCDCDC] dark:border-[#262626]"
                >
                  <div className="rounded border border-[#B8C4DD] dark:border-[#344569] bg-[#ECEFF6] dark:bg-[#192030] p-2.5 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-[#2E487D] dark:text-[#8EB0F5]">
                        <Link2 className="w-3 h-3" />
                        <span>{t.nestedLiveLinkLabel}</span>
                      </span>
                      <span className="inline-flex items-center gap-1 text-[10px] font-medium text-[#536280] dark:text-[#96A9CE]">
                        <Lock className="w-2.5 h-2.5" />
                        <span>{t.nestedReadOnlyBadge}</span>
                      </span>
                    </div>

                    <div className="text-xs font-semibold text-[#152038] dark:text-[#E6EEFF] truncate">
                      {linkedDoc?.name ?? selectedClip.linkedProjectName ?? selectedClip.name}
                    </div>

                    <div className="flex items-center justify-between text-[10px] font-mono-tabular text-[#536280] dark:text-[#96A9CE]">
                      <span>
                        {linkedDoc ? `${linkedDoc.clips.length} ${t.nestedClipsCountLabel}` : '—'}
                      </span>
                      <span data-testid="inspector-nested-source-duration">
                        {t.nestedSourceDurationLabel}: {liveDur.toFixed(1)}s
                      </span>
                    </div>

                    <p
                      data-testid="inspector-nested-readonly-note"
                      className="text-[10px] leading-snug text-[#4E5E7A] dark:text-[#8FA3CC]"
                    >
                      {t.nestedReadOnlyHint}
                    </p>

                    <div className="pt-0.5">
                      <button
                        type="button"
                        data-testid="btn-sync-linked-duration"
                        onClick={() => onSyncLinkedClipDuration(selectedClip.id)}
                        className="w-full flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-xs text-[11px] font-medium border border-[#B8C4DD] dark:border-[#3A4D75] bg-white dark:bg-[#141926] text-[#2A3C61] dark:text-[#B4C8EE] hover:border-[#E59A3C] cursor-pointer"
                      >
                        <RefreshCw className="w-3.5 h-3.5 shrink-0" />
                        <span className="truncate">{t.nestedSyncDurationBtn}</span>
                      </button>
                    </div>
                  </div>

                  {/* Nested Project Audio Mix Control */}
                  <div className="space-y-1.5 pt-0.5">
                    <div className="flex items-center justify-between">
                      <span className="text-[10px] font-semibold text-[#666666] dark:text-[#8E8E8E]">
                        {t.nestedAudioSection}
                      </span>
                      <button
                        type="button"
                        data-testid="btn-toggle-nested-audio-mute"
                        aria-pressed={linkedMuted}
                        onClick={() =>
                          onUpdateClip(selectedClip.id, (c) => ({
                            ...c,
                            linkedAudioMuted: !c.linkedAudioMuted,
                          }))
                        }
                        className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-xs text-[10px] font-medium border cursor-pointer ${
                          linkedMuted
                            ? 'border-red-500/60 bg-red-500/15 text-red-500'
                            : 'border-[#CCCCCC] dark:border-[#303030] text-[#555555] dark:text-[#AAAAAA]'
                        }`}
                      >
                        {linkedMuted ? (
                          <VolumeX className="w-3 h-3" />
                        ) : (
                          <Volume2 className="w-3 h-3" />
                        )}
                        <span>
                          {linkedMuted
                            ? 'MUTE'
                            : `${linkedGain}% (${formatDb(volumePercentToDb(linkedGain))})`}
                        </span>
                      </button>
                    </div>
                    <input
                      type="range"
                      aria-label={t.nestedAudioSection}
                      min={0}
                      max={200}
                      step={1}
                      value={linkedGain}
                      onChange={(e) => {
                        const val = Number.parseInt(e.target.value, 10);
                        onUpdateClip(selectedClip.id, (c) => ({
                          ...c,
                          linkedAudioGain: val,
                        }));
                      }}
                      className="w-full nle-slider bg-[#CCCCCC] dark:bg-[#2C2C2C]"
                    />
                  </div>
                </div>
              );
            })()}

            {/* VIDEO SLOT SOURCE + KEN BURNS CONTROLS (Standard Footage Clips) */}
            {selectedClip.type === 'video' && !selectedClip.linkedProjectId && (
              <div className="space-y-2 pb-3 border-b border-[#DCDCDC] dark:border-[#262626]">
                <div className="text-[10px] font-semibold text-[#555555] dark:text-[#969696]">
                  {t.replaceVideoSource}
                </div>
                <div className="flex items-center gap-1">
                  <select
                    aria-label={t.replaceVideoSource}
                    value={selectedClip.mediaId ?? ''}
                    onChange={(e) => {
                      const chosen = media.find((m) => m.id === e.target.value);
                      if (chosen) {
                        onUpdateClip(selectedClip.id, (c) => ({
                          ...c,
                          mediaId: chosen.id,
                          name: chosen.name,
                        }));
                      }
                    }}
                    className="flex-1 min-w-0 text-[11px] px-2 py-1 rounded-xs bg-white dark:bg-[#131313] border border-[#D4D4D4] dark:border-[#2A2A2A] text-[#1A1A1A] dark:text-[#E5E5E5] outline-none"
                  >
                    {videoMediaAssets.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.name}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={() => replaceVideoRef.current?.click()}
                    aria-label={t.importLocalMedia}
                    title={t.importLocalMedia}
                    className="p-1.5 rounded-xs bg-[#222222] text-white dark:bg-[#2A2A2A] dark:text-[#E59A3C] hover:opacity-90 shrink-0 cursor-pointer"
                  >
                    <Upload className="w-3.5 h-3.5" />
                  </button>
                </div>

                <label className="flex items-center justify-between pt-0.5 text-[11px] text-[#444444] dark:text-[#BBBBBB] cursor-pointer">
                  <span>{t.kenBurnsToggle}</span>
                  <input
                    type="checkbox"
                    checked={Boolean(selectedClip.kenBurns?.enabled)}
                    onChange={(e) =>
                      onUpdateClip(selectedClip.id, (c) => ({
                        ...c,
                        kenBurns: {
                          enabled: e.target.checked,
                          startScale: c.kenBurns?.startScale ?? 100,
                          endScale: c.kenBurns?.endScale ?? 108,
                          panX: c.kenBurns?.panX ?? 0,
                          panY: c.kenBurns?.panY ?? -10,
                        },
                      }))
                    }
                    className="accent-[#E59A3C] w-3.5 h-3.5"
                  />
                </label>

                {selectedClip.kenBurns?.enabled && (
                  <div
                    data-testid="inspector-ken-burns-controls"
                    className="grid grid-cols-2 gap-1.5 pt-0.5"
                  >
                    <ScrubField
                      id="kb-start-scale"
                      label={t.kenBurnsStart}
                      value={selectedClip.kenBurns.startScale}
                      min={80}
                      max={160}
                      step={1}
                      unit="%"
                      onChange={(val) =>
                        onUpdateClip(selectedClip.id, (c) => ({
                          ...c,
                          kenBurns: {
                            enabled: true,
                            startScale: val,
                            endScale: c.kenBurns?.endScale ?? 108,
                            panX: c.kenBurns?.panX ?? 0,
                            panY: c.kenBurns?.panY ?? -10,
                          },
                        }))
                      }
                    />
                    <ScrubField
                      id="kb-end-scale"
                      label={t.kenBurnsEnd}
                      value={selectedClip.kenBurns.endScale}
                      min={80}
                      max={160}
                      step={1}
                      unit="%"
                      onChange={(val) =>
                        onUpdateClip(selectedClip.id, (c) => ({
                          ...c,
                          kenBurns: {
                            enabled: true,
                            startScale: c.kenBurns?.startScale ?? 100,
                            endScale: val,
                            panX: c.kenBurns?.panX ?? 0,
                            panY: c.kenBurns?.panY ?? -10,
                          },
                        }))
                      }
                    />
                    <ScrubField
                      id="kb-pan-x"
                      label={t.kenBurnsPanX}
                      value={selectedClip.kenBurns.panX}
                      min={-120}
                      max={120}
                      step={1}
                      unit="px"
                      onChange={(val) =>
                        onUpdateClip(selectedClip.id, (c) => ({
                          ...c,
                          kenBurns: {
                            enabled: true,
                            startScale: c.kenBurns?.startScale ?? 100,
                            endScale: c.kenBurns?.endScale ?? 108,
                            panX: val,
                            panY: c.kenBurns?.panY ?? -10,
                          },
                        }))
                      }
                    />
                    <ScrubField
                      id="kb-pan-y"
                      label={t.kenBurnsPanY}
                      value={selectedClip.kenBurns.panY}
                      min={-120}
                      max={120}
                      step={1}
                      unit="px"
                      onChange={(val) =>
                        onUpdateClip(selectedClip.id, (c) => ({
                          ...c,
                          kenBurns: {
                            enabled: true,
                            startScale: c.kenBurns?.startScale ?? 100,
                            endScale: c.kenBurns?.endScale ?? 108,
                            panX: c.kenBurns?.panX ?? 0,
                            panY: val,
                          },
                        }))
                      }
                    />
                  </div>
                )}
              </div>
            )}

            {/* TEXT PROPERTIES */}
            {selectedClip.type === 'text' && selectedClip.text && (
              <div className="space-y-2 pb-3 border-b border-[#DCDCDC] dark:border-[#262626]">
                <h3 className="text-[10px] font-semibold text-[#555555] dark:text-[#969696]">
                  {t.textSection}
                </h3>

                {(selectedClip.text.styleVariant === 'title-liturgy' ||
                  selectedClip.text.styleVariant === 'outro-sacred' ||
                  Boolean(selectedClip.text.metaContent)) && (
                  <input
                    aria-label={t.metaText}
                    type="text"
                    placeholder={t.metaText}
                    value={selectedClip.text.metaContent ?? ''}
                    onChange={(e) =>
                      onUpdateClip(selectedClip.id, (c) => ({
                        ...c,
                        text: c.text ? { ...c.text, metaContent: e.target.value } : c.text,
                      }))
                    }
                    className="w-full text-[11px] px-2 py-1 rounded-xs bg-white dark:bg-[#131313] border border-[#D4D4D4] dark:border-[#2A2A2A] text-[#555555] dark:text-[#D5B278] outline-none focus:border-[#E59A3C]"
                  />
                )}

                <input
                  aria-label={t.primaryText}
                  type="text"
                  value={selectedClip.text.content}
                  onChange={(e) =>
                    onUpdateClip(selectedClip.id, (c) => ({
                      ...c,
                      text: c.text ? { ...c.text, content: e.target.value } : c.text,
                    }))
                  }
                  className="w-full text-xs px-2 py-1.5 rounded-xs bg-white dark:bg-[#131313] border border-[#D4D4D4] dark:border-[#2A2A2A] text-[#1A1A1A] dark:text-[#EAEAEA] outline-none focus:border-[#E59A3C]"
                />

                <input
                  aria-label={t.secondaryText}
                  type="text"
                  placeholder={t.secondaryText}
                  value={selectedClip.text.subContent}
                  onChange={(e) =>
                    onUpdateClip(selectedClip.id, (c) => ({
                      ...c,
                      text: c.text ? { ...c.text, subContent: e.target.value } : c.text,
                    }))
                  }
                  className="w-full text-[11px] px-2 py-1 rounded-xs bg-white dark:bg-[#131313] border border-[#D4D4D4] dark:border-[#2A2A2A] text-[#333333] dark:text-[#CCCCCC] outline-none focus:border-[#E59A3C]"
                />

                <div className="grid grid-cols-2 gap-1.5">
                  <ScrubField
                    id="inspector-font-size"
                    label={t.fontSize}
                    value={selectedClip.text.fontSize}
                    min={18}
                    max={140}
                    step={1}
                    unit="px"
                    onChange={(val) =>
                      onUpdateClip(selectedClip.id, (c) => ({
                        ...c,
                        text: c.text ? { ...c.text, fontSize: val } : c.text,
                      }))
                    }
                  />
                  <ScrubField
                    id="inspector-bg-opacity"
                    label={t.bgOpacity}
                    value={selectedClip.text.bgOpacity}
                    min={0}
                    max={100}
                    step={1}
                    unit="%"
                    onChange={(val) =>
                      onUpdateClip(selectedClip.id, (c) => ({
                        ...c,
                        text: c.text ? { ...c.text, bgOpacity: val } : c.text,
                      }))
                    }
                  />
                </div>

                <div className="grid grid-cols-3 gap-1.5">
                  {(
                    [
                      { key: 'color', label: t.textColor, val: selectedClip.text.color },
                      { key: 'accentColor', label: t.accentColor, val: selectedClip.text.accentColor },
                      { key: 'bgColor', label: t.bgColor, val: selectedClip.text.bgColor },
                    ] as const
                  ).map((item) => (
                    <label
                      key={item.key}
                      className="flex items-center justify-between px-1.5 py-1 rounded-xs bg-white dark:bg-[#131313] border border-[#D4D4D4] dark:border-[#2A2A2A] text-[10px] text-[#666666] dark:text-[#8E8E8E] cursor-pointer"
                    >
                      <span>{item.label}</span>
                      <input
                        type="color"
                        value={item.val}
                        onChange={(e) =>
                          onUpdateClip(selectedClip.id, (c) => ({
                            ...c,
                            text: c.text ? { ...c.text, [item.key]: e.target.value } : c.text,
                          }))
                        }
                        className="w-4 h-4 rounded-xs cursor-pointer bg-transparent border-0"
                      />
                    </label>
                  ))}
                </div>

                <div className="grid grid-cols-2 gap-1.5">
                  <select
                    aria-label={t.animIn}
                    value={selectedClip.text.animationIn}
                    onChange={(e) =>
                      onUpdateClip(selectedClip.id, (c) => ({
                        ...c,
                        text: c.text
                          ? { ...c.text, animationIn: e.target.value as TextAnimationType }
                          : c.text,
                      }))
                    }
                    className="text-[11px] px-1.5 py-1 rounded-xs bg-white dark:bg-[#131313] border border-[#D4D4D4] dark:border-[#2A2A2A] text-[#1A1A1A] dark:text-[#E2E2E2]"
                  >
                    <option value="none">{locale === 'id' ? 'Masuk: Tanpa' : 'In: None'}</option>
                    <option value="fade">{locale === 'id' ? 'Masuk: Pudar' : 'In: Fade'}</option>
                    <option value="slide-up">
                      {locale === 'id' ? 'Masuk: Geser Atas' : 'In: Slide Up'}
                    </option>
                    <option value="slide-left">
                      {locale === 'id' ? 'Masuk: Geser Kiri' : 'In: Slide Left'}
                    </option>
                    <option value="pop-scale">{locale === 'id' ? 'Masuk: Pop' : 'In: Pop'}</option>
                    <option value="typewriter">
                      {locale === 'id' ? 'Masuk: Ketik' : 'In: Typewriter'}
                    </option>
                    <option value="wipe">{locale === 'id' ? 'Masuk: Sapu' : 'In: Wipe'}</option>
                  </select>
                  <select
                    aria-label={t.animOut}
                    value={selectedClip.text.animationOut}
                    onChange={(e) =>
                      onUpdateClip(selectedClip.id, (c) => ({
                        ...c,
                        text: c.text
                          ? { ...c.text, animationOut: e.target.value as TextAnimationType }
                          : c.text,
                      }))
                    }
                    className="text-[11px] px-1.5 py-1 rounded-xs bg-white dark:bg-[#131313] border border-[#D4D4D4] dark:border-[#2A2A2A] text-[#1A1A1A] dark:text-[#E2E2E2]"
                  >
                    <option value="none">{locale === 'id' ? 'Keluar: Tanpa' : 'Out: None'}</option>
                    <option value="fade">{locale === 'id' ? 'Keluar: Pudar' : 'Out: Fade'}</option>
                    <option value="slide-left">
                      {locale === 'id' ? 'Keluar: Geser Kiri' : 'Out: Slide Left'}
                    </option>
                  </select>
                </div>
              </div>
            )}

            {/* DEDICATED COLOR GRADING & 3D LUT + LIVE SCOPE + COLOR WHEELS */}
            {selectedClip.type === 'color' && selectedClip.colorGrade && (
              <div className="space-y-3 pb-3 border-b border-[#DCDCDC] dark:border-[#262626]">
                <RgbHistogramScope data={histogram} title={t.rgbScopeTitle} />

                <div className="flex items-center justify-between pt-1">
                  <h3 className="text-[10px] font-semibold text-[#555555] dark:text-[#969696]">
                    {t.colorWheelsTitle}
                  </h3>
                  <button
                    type="button"
                    onClick={() =>
                      patchColorGrade({
                        ...DEFAULT_COLOR_GRADE,
                        lutId: 'none',
                        exposure: 0,
                        contrast: 0,
                        saturation: 0,
                        temperature: 0,
                        tint: 0,
                        highlights: 0,
                        shadows: 0,
                        vignette: 0,
                      })
                    }
                    className="flex items-center gap-1 text-[10px] text-[#777777] hover:text-[#E59A3C] cursor-pointer"
                  >
                    <RotateCcw className="w-2.5 h-2.5" />
                    <span>{t.resetColor}</span>
                  </button>
                </div>

                {/* 3 Interactive Wheels (Lift / Gamma / Gain) */}
                <div className="grid grid-cols-3 gap-1 py-1">
                  <ColorWheel
                    label={t.wheelShadows}
                    xVal={selectedClip.colorGrade.shadows}
                    yVal={selectedClip.colorGrade.tint}
                    onChange={(x, y) => patchColorGrade({ shadows: x, tint: y })}
                  />
                  <ColorWheel
                    label={t.wheelMidtones}
                    xVal={selectedClip.colorGrade.temperature}
                    yVal={Math.round(selectedClip.colorGrade.exposure * 50)}
                    onChange={(x, y) =>
                      patchColorGrade({ temperature: x, exposure: roundPrecision(y / 50, 2) })
                    }
                  />
                  <ColorWheel
                    label={t.wheelHighlights}
                    xVal={selectedClip.colorGrade.highlights}
                    yVal={selectedClip.colorGrade.contrast}
                    onChange={(x, y) => patchColorGrade({ highlights: x, contrast: y })}
                  />
                </div>

                {/* LUT Preset & .cube Upload */}
                <div className="flex items-center gap-1">
                  <select
                    aria-label={t.lutPreset}
                    value={selectedClip.colorGrade.lutId}
                    onChange={(e) => patchColorGrade({ lutId: e.target.value })}
                    className="flex-1 min-w-0 text-[11px] px-2 py-1 rounded-xs bg-white dark:bg-[#131313] border border-[#D4D4D4] dark:border-[#2A2A2A] text-[#1A1A1A] dark:text-[#E5E5E5]"
                  >
                    {BUILTIN_LUTS.map((l) => (
                      <option key={l.id} value={l.id}>
                        {l.name}
                      </option>
                    ))}
                    {selectedClip.colorGrade.customLut && (
                      <option value="custom">
                        .cube · {selectedClip.colorGrade.customLutName ?? 'Custom 3D LUT'}
                      </option>
                    )}
                  </select>
                  <button
                    type="button"
                    onClick={() => cubeFileRef.current?.click()}
                    title={t.importCubeLut}
                    aria-label={t.importCubeLut}
                    className="p-1.5 rounded-xs bg-white dark:bg-[#131313] border border-[#D4D4D4] dark:border-[#2A2A2A] text-[#555555] dark:text-[#BBBBBB] hover:border-[#E59A3C] cursor-pointer"
                  >
                    <Upload className="w-3.5 h-3.5" />
                  </button>
                </div>

                {/* Dense 2-Column Scrubbable Grading Grid */}
                <div className="grid grid-cols-2 gap-1.5">
                  <ScrubField
                    id="color-lut-intensity"
                    label={t.lutIntensity}
                    value={selectedClip.colorGrade.lutIntensity}
                    min={0}
                    max={100}
                    step={1}
                    unit="%"
                    onChange={(val) => patchColorGrade({ lutIntensity: val })}
                  />
                  <ScrubField
                    id="color-exposure"
                    label={t.exposure}
                    value={selectedClip.colorGrade.exposure}
                    min={-2}
                    max={2}
                    step={0.02}
                    unit="EV"
                    onChange={(val) => patchColorGrade({ exposure: val })}
                  />
                  <ScrubField
                    id="color-contrast"
                    label={t.contrast}
                    value={selectedClip.colorGrade.contrast}
                    min={-100}
                    max={100}
                    step={1}
                    onChange={(val) => patchColorGrade({ contrast: val })}
                  />
                  <ScrubField
                    id="color-saturation"
                    label={t.saturation}
                    value={selectedClip.colorGrade.saturation}
                    min={-100}
                    max={100}
                    step={1}
                    onChange={(val) => patchColorGrade({ saturation: val })}
                  />
                  <ScrubField
                    id="color-temperature"
                    label={t.temperature}
                    value={selectedClip.colorGrade.temperature}
                    min={-100}
                    max={100}
                    step={1}
                    onChange={(val) => patchColorGrade({ temperature: val })}
                  />
                  <ScrubField
                    id="color-tint"
                    label={t.tint}
                    value={selectedClip.colorGrade.tint}
                    min={-100}
                    max={100}
                    step={1}
                    onChange={(val) => patchColorGrade({ tint: val })}
                  />
                  <ScrubField
                    id="color-highlights"
                    label={t.highlights}
                    value={selectedClip.colorGrade.highlights}
                    min={-100}
                    max={100}
                    step={1}
                    onChange={(val) => patchColorGrade({ highlights: val })}
                  />
                  <ScrubField
                    id="color-shadows"
                    label={t.shadows}
                    value={selectedClip.colorGrade.shadows}
                    min={-100}
                    max={100}
                    step={1}
                    onChange={(val) => patchColorGrade({ shadows: val })}
                  />
                  <ScrubField
                    id="color-vignette"
                    label={t.vignette}
                    value={selectedClip.colorGrade.vignette}
                    min={0}
                    max={100}
                    step={1}
                    unit="%"
                    onChange={(val) => patchColorGrade({ vignette: val })}
                  />
                  <ScrubField
                    id="color-layer-opacity"
                    label={t.opacity}
                    value={selectedClip.transform.opacity}
                    min={0}
                    max={100}
                    step={1}
                    unit="%"
                    onChange={(val) => patchTransform({ opacity: val })}
                  />
                </div>
              </div>
            )}

            {/* AUDIO & MIXING INSPECTOR */}
            {selectedClip.type === 'audio' && (() => {
              const audioCfg = selectedClip.audio ?? DEFAULT_AUDIO_CONFIG;
              const gainDb = audioCfg.muted ? -Infinity : volumePercentToDb(audioCfg.volume);
              const panLabel =
                Math.abs(audioCfg.pan) < 2
                  ? t.audioPanCenter
                  : audioCfg.pan < 0
                    ? `L ${Math.abs(Math.round(audioCfg.pan))}%`
                    : `R ${Math.round(audioCfg.pan)}%`;
              return (
                <div
                  data-testid="audio-inspector-section"
                  className="space-y-3 pb-3 border-b border-[#DCDCDC] dark:border-[#262626]"
                >
                  <div className="flex items-center justify-between">
                    <h3 className="text-[10px] font-semibold text-[#247369] dark:text-[#4BB8AA]">
                      {t.audioSection}
                    </h3>
                    <button
                      type="button"
                      onClick={() => patchAudio({ ...DEFAULT_AUDIO_CONFIG })}
                      className="flex items-center gap-1 text-[10px] text-[#777777] hover:text-[#E59A3C] cursor-pointer"
                    >
                      <RotateCcw className="w-2.5 h-2.5" />
                      <span>{t.resetAudio}</span>
                    </button>
                  </div>

                  {/* Audio Source Picker & Local Upload */}
                  <div className="space-y-1">
                    <div className="text-[10px] font-medium text-[#666666] dark:text-[#8E8E8E]">
                      {t.audioSource}
                    </div>
                    <div className="flex items-center gap-1">
                      <select
                        aria-label={t.audioSource}
                        value={selectedClip.mediaId ?? ''}
                        onChange={(e) => {
                          const chosen = audioMediaAssets.find((m) => m.id === e.target.value);
                          if (chosen) {
                            onUpdateClip(selectedClip.id, (c) => ({
                              ...c,
                              mediaId: chosen.id,
                              name: chosen.name,
                            }));
                          }
                        }}
                        className="flex-1 min-w-0 text-[11px] px-2 py-1 rounded-xs bg-white dark:bg-[#131313] border border-[#D4D4D4] dark:border-[#2A2A2A] text-[#1A1A1A] dark:text-[#E5E5E5] outline-none"
                      >
                        {audioMediaAssets.map((m) => (
                          <option key={m.id} value={m.id}>
                            {m.name}
                          </option>
                        ))}
                      </select>
                      <button
                        type="button"
                        onClick={() => replaceAudioRef.current?.click()}
                        aria-label={t.importLocalAudio}
                        title={t.importLocalAudio}
                        className="p-1.5 rounded-xs bg-[#1E5C56] text-white hover:opacity-90 shrink-0 cursor-pointer"
                      >
                        <Upload className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  {/* Volume / Gain + Live dB Readout + Clip Mute */}
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-[10px]">
                      <span className="font-medium text-[#555555] dark:text-[#9A9A9A]">
                        {t.audioVolume}
                      </span>
                      <span
                        data-testid="inspector-audio-db"
                        className="font-mono-tabular font-semibold text-[#247369] dark:text-[#5AC8BA]"
                      >
                        {audioCfg.volume}% · {formatDb(gainDb)}
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        data-testid="inspector-clip-mute-btn"
                        aria-pressed={audioCfg.muted}
                        aria-label={t.audioMuteClip}
                        title={t.audioMuteClip}
                        onClick={() => patchAudio({ muted: !audioCfg.muted })}
                        className={`p-1 rounded-xs border transition-colors cursor-pointer shrink-0 ${
                          audioCfg.muted
                            ? 'border-red-500/70 bg-red-600/85 text-white'
                            : 'border-[#CCCCCC] dark:border-[#2E2E2E] bg-white dark:bg-[#131313] text-[#555555] dark:text-[#AAAAAA]'
                        }`}
                      >
                        {audioCfg.muted ? (
                          <VolumeX className="w-3.5 h-3.5" />
                        ) : (
                          <Volume2 className="w-3.5 h-3.5" />
                        )}
                      </button>
                      <input
                        type="range"
                        aria-label={t.audioVolume}
                        min={0}
                        max={200}
                        step={1}
                        value={audioCfg.volume}
                        onChange={(e) =>
                          patchAudio({
                            volume: Number.parseInt(e.target.value, 10),
                            muted: false,
                          })
                        }
                        className="flex-1 nle-slider bg-[#CCCCCC] dark:bg-[#2C2C2C]"
                      />
                    </div>
                  </div>

                  {/* Stereo Pan (L / Center / R) */}
                  <div className="space-y-1">
                    <div className="flex items-center justify-between text-[10px]">
                      <span className="font-medium text-[#555555] dark:text-[#9A9A9A]">
                        {t.audioPan}
                      </span>
                      <span className="font-mono-tabular text-[#444444] dark:text-[#CCCCCC]">
                        {panLabel}
                      </span>
                    </div>
                    <input
                      type="range"
                      aria-label={t.audioPan}
                      min={-100}
                      max={100}
                      step={1}
                      value={audioCfg.pan}
                      onChange={(e) =>
                        patchAudio({ pan: Number.parseInt(e.target.value, 10) })
                      }
                      className="w-full nle-slider bg-[#CCCCCC] dark:bg-[#2C2C2C]"
                    />
                  </div>

                  {/* Fade-In / Fade-Out Scrub Fields */}
                  <div className="grid grid-cols-2 gap-1.5">
                    <ScrubField
                      id="audio-fade-in"
                      label={t.audioFadeIn}
                      value={audioCfg.fadeIn}
                      min={0}
                      max={10}
                      step={0.1}
                      unit="s"
                      onChange={(val) => patchAudio({ fadeIn: val })}
                    />
                    <ScrubField
                      id="audio-fade-out"
                      label={t.audioFadeOut}
                      value={audioCfg.fadeOut}
                      min={0}
                      max={10}
                      step={0.1}
                      unit="s"
                      onChange={(val) => patchAudio({ fadeOut: val })}
                    />
                  </div>

                  {/* Smart Auto-Ducking Control (A2+ only; A1 shows role note) */}
                  {isPrimaryVoiceTrack ? (
                    <p
                      data-testid="audio-a1-trigger-note"
                      className="text-[10px] leading-snug px-2 py-1.5 rounded-xs bg-[#EAEAEA] dark:bg-[#1D1D1D] border border-[#D4D4D4] dark:border-[#2A2A2A] text-[#555555] dark:text-[#8E8E8E]"
                    >
                      {t.audioDuckingSourceNote}
                    </p>
                  ) : (
                    <div className="space-y-1 pt-0.5">
                      <ScrubField
                        id="audio-ducking"
                        label={t.audioDucking}
                        value={audioCfg.ducking ?? 0}
                        min={0}
                        max={90}
                        step={5}
                        unit="%"
                        onChange={(val) => patchAudio({ ducking: val })}
                      />
                      <p className="text-[9px] text-[#777777] dark:text-[#7E7E7E] leading-snug">
                        {t.audioDuckingHint}
                      </p>
                    </div>
                  )}
                </div>
              );
            })()}

            {/* COLLAPSIBLE PRECISION TRANSFORM + KEYFRAMES + BLEND MODE (Video & Text) */}
            {selectedClip.type !== 'color' && selectedClip.type !== 'audio' && (
              <InspectorSection
                title={t.transformSection}
                isOpen={transformOpen}
                onToggle={() => setTransformOpen((v) => !v)}
                summary={`${liveTransform.scale}% · ${liveTransform.opacity}%`}
                actions={
                  <>
                    {/* Keyframe Navigation & Diamond Toggle */}
                    <div className="flex items-center rounded-xs border border-[#D4D4D4] dark:border-[#2C2C2C] bg-white dark:bg-[#131313]">
                      <button
                        type="button"
                        data-testid="btn-prev-keyframe"
                        disabled={prevKeyframeLocalTime === null}
                        onClick={() => {
                          if (prevKeyframeLocalTime !== null) {
                            onSeek(roundPrecision(selectedClip.startTime + prevKeyframeLocalTime, 3));
                          }
                        }}
                        aria-label={t.keyframePrev}
                        title={t.keyframePrev}
                        className="p-0.5 text-[#666666] dark:text-[#9A9A9A] hover:text-[#111111] dark:hover:text-[#F0F0F0] disabled:opacity-30 cursor-pointer disabled:cursor-not-allowed"
                      >
                        <ChevronLeft className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        data-testid="btn-toggle-keyframe"
                        onClick={handleToggleKeyframe}
                        aria-pressed={Boolean(activeKeyframe)}
                        aria-label={t.keyframeToggle}
                        title={t.keyframeToggle}
                        className={`p-0.5 transition-colors cursor-pointer ${
                          activeKeyframe
                            ? 'text-[#E59A3C]'
                            : selectedClip.keyframes && selectedClip.keyframes.length > 0
                              ? 'text-[#B96F12]/70 dark:text-[#E59A3C]/55 hover:text-[#E59A3C]'
                              : 'text-[#777777] hover:text-[#E59A3C]'
                        }`}
                      >
                        <Diamond
                          className="w-3 h-3"
                          fill={activeKeyframe ? 'currentColor' : 'none'}
                        />
                      </button>
                      <button
                        type="button"
                        data-testid="btn-next-keyframe"
                        disabled={nextKeyframeLocalTime === null}
                        onClick={() => {
                          if (nextKeyframeLocalTime !== null) {
                            onSeek(roundPrecision(selectedClip.startTime + nextKeyframeLocalTime, 3));
                          }
                        }}
                        aria-label={t.keyframeNext}
                        title={t.keyframeNext}
                        className="p-0.5 text-[#666666] dark:text-[#9A9A9A] hover:text-[#111111] dark:hover:text-[#F0F0F0] disabled:opacity-30 cursor-pointer disabled:cursor-not-allowed"
                      >
                        <ChevronRight className="w-3 h-3" />
                      </button>
                    </div>

                    <button
                      type="button"
                      onClick={handleResetTransform}
                      className="flex items-center gap-0.5 text-[10px] text-[#777777] hover:text-[#E59A3C] cursor-pointer ml-1"
                    >
                      <RotateCcw className="w-2.5 h-2.5" />
                      <span>{t.resetTransform}</span>
                    </button>
                  </>
                }
              >
                {/* Compact Active Keyframe Strip */}
                {selectedClip.keyframes && selectedClip.keyframes.length > 0 && (
                  <div
                    data-testid="inspector-keyframe-status"
                    className="flex items-center justify-between gap-2 px-2 py-1 rounded-xs bg-[#E59A3C]/10 border border-[#E59A3C]/35 text-[10px]"
                  >
                    <span className="font-mono-tabular text-[#9C5C0E] dark:text-[#E59A3C] truncate">
                      {selectedClip.keyframes.length} KF · {t.keyframeActiveHint}
                    </span>
                    <button
                      type="button"
                      data-testid="btn-clear-keyframes"
                      onClick={handleClearKeyframes}
                      aria-label={t.keyframeClear}
                      title={t.keyframeClear}
                      className="p-0.5 text-[#9C5C0E] dark:text-[#E59A3C] hover:text-red-500 shrink-0 cursor-pointer"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </div>
                )}

                {/* 2-column paired scrubbable fields (always balanced 6 cells) */}
                <div className="grid grid-cols-2 gap-1.5">
                  <ScrubField
                    id="transform-x"
                    label={t.posX}
                    value={liveTransform.x}
                    min={-1920}
                    max={1920}
                    step={0.5}
                    unit="px"
                    onChange={(val) => patchTransform({ x: val })}
                  />
                  <ScrubField
                    id="transform-y"
                    label={t.posY}
                    value={liveTransform.y}
                    min={-1080}
                    max={1080}
                    step={0.5}
                    unit="px"
                    onChange={(val) => patchTransform({ y: val })}
                  />
                  <ScrubField
                    id="transform-scale"
                    label={t.scale}
                    value={liveTransform.scale}
                    min={10}
                    max={300}
                    step={0.5}
                    unit="%"
                    onChange={(val) => patchTransform({ scale: val })}
                  />
                  <ScrubField
                    id="transform-rotation"
                    label={t.rotation}
                    value={liveTransform.rotation}
                    min={-180}
                    max={180}
                    step={0.1}
                    unit="°"
                    onChange={(val) => patchTransform({ rotation: val })}
                  />
                  <ScrubField
                    id="transform-opacity"
                    label={t.opacity}
                    value={liveTransform.opacity}
                    min={0}
                    max={100}
                    step={1}
                    unit="%"
                    onChange={(val) => patchTransform({ opacity: val })}
                  />
                  {selectedClip.type === 'video' ? (
                    <div className="grid grid-cols-2 gap-1">
                      <button
                        type="button"
                        onClick={() => patchTransform({ flipH: !selectedClip.transform.flipH })}
                        className={`rounded-xs text-[10px] font-medium border cursor-pointer ${
                          selectedClip.transform.flipH
                            ? 'border-[#E59A3C] bg-[#E59A3C]/15 text-[#111111] dark:text-[#E59A3C]'
                            : 'border-[#D4D4D4] dark:border-[#2A2A2A] bg-white dark:bg-[#131313] text-[#666666] dark:text-[#969696]'
                        }`}
                      >
                        {t.flipH}
                      </button>
                      <button
                        type="button"
                        onClick={() => patchTransform({ flipV: !selectedClip.transform.flipV })}
                        className={`rounded-xs text-[10px] font-medium border cursor-pointer ${
                          selectedClip.transform.flipV
                            ? 'border-[#E59A3C] bg-[#E59A3C]/15 text-[#111111] dark:text-[#E59A3C]'
                            : 'border-[#D4D4D4] dark:border-[#2A2A2A] bg-white dark:bg-[#131313] text-[#666666] dark:text-[#969696]'
                        }`}
                      >
                        {t.flipV}
                      </button>
                    </div>
                  ) : selectedClip.type === 'text' && selectedClip.text ? (
                    /* Text Alignment Control in 6th cell (balances grid + useful NLE control) */
                    <div
                      role="group"
                      aria-label={t.textAlignLabel}
                      className="grid grid-cols-3 gap-0.5 p-0.5 rounded-xs bg-white dark:bg-[#131313] border border-[#D4D4D4] dark:border-[#2A2A2A]"
                    >
                      {(
                        [
                          { id: 'left', icon: <AlignLeft className="w-3 h-3" />, title: 'Left' },
                          { id: 'center', icon: <AlignCenter className="w-3 h-3" />, title: 'Center' },
                          { id: 'right', icon: <AlignRight className="w-3 h-3" />, title: 'Right' },
                        ] as const
                      ).map((al) => {
                        const isActive = selectedClip.text?.align === al.id;
                        return (
                          <button
                            key={al.id}
                            type="button"
                            data-testid={`btn-text-align-${al.id}`}
                            aria-pressed={isActive}
                            aria-label={`${t.textAlignLabel} ${al.title}`}
                            title={`${t.textAlignLabel} ${al.title}`}
                            onClick={() =>
                              onUpdateClip(selectedClip.id, (c) => ({
                                ...c,
                                text: c.text ? { ...c.text, align: al.id } : c.text,
                              }))
                            }
                            className={`flex items-center justify-center rounded-xs cursor-pointer transition-colors ${
                              isActive
                                ? 'bg-[#222222] text-white dark:bg-[#E59A3C] dark:text-[#111111]'
                                : 'text-[#666666] dark:text-[#8E8E8E] hover:text-[#111111] dark:hover:text-[#EFEFEF]'
                            }`}
                          >
                            {al.icon}
                          </button>
                        );
                      })}
                    </div>
                  ) : null}
                </div>

                {/* Blend Mode Compositing Selector */}
                <div className="flex items-center justify-between gap-2 pt-0.5">
                  <label
                    htmlFor="inspector-blend-mode"
                    className="text-[10px] font-medium text-[#666666] dark:text-[#8E8E8E] shrink-0"
                  >
                    {t.blendModeLabel}
                  </label>
                  <select
                    id="inspector-blend-mode"
                    data-testid="inspector-blend-mode"
                    aria-label={t.blendModeLabel}
                    value={selectedClip.blendMode ?? 'normal'}
                    onChange={(e) =>
                      onUpdateClip(selectedClip.id, (c) => ({
                        ...c,
                        blendMode: e.target.value as BlendMode,
                      }))
                    }
                    className="flex-1 min-w-0 text-[11px] px-1.5 py-1 rounded-xs bg-white dark:bg-[#131313] border border-[#D4D4D4] dark:border-[#2A2A2A] text-[#1A1A1A] dark:text-[#E2E2E2]"
                  >
                    {BLEND_MODE_OPTIONS.map((opt) => (
                      <option key={opt.id} value={opt.id}>
                        {locale === 'id' ? opt.labelId : opt.labelEn}
                      </option>
                    ))}
                  </select>
                </div>
              </InspectorSection>
            )}

            {/* COLLAPSIBLE EDGE CROP (Video Clips — auto-collapsed when 0%) */}
            {selectedClip.type === 'video' && (() => {
              const cropCfg = normalizeCrop(selectedClip.crop);
              const cropActive = hasActiveCrop(cropCfg);
              const cropSummary = cropActive
                ? `${cropCfg.top}/${cropCfg.right}/${cropCfg.bottom}/${cropCfg.left}%`
                : '0%';
              return (
                <InspectorSection
                  testId="inspector-crop-section"
                  title={t.cropSection}
                  isOpen={cropOpen}
                  onToggle={() => setCropOpen((v) => !v)}
                  summary={cropSummary}
                  actions={
                    <button
                      type="button"
                      data-testid="btn-reset-crop"
                      onClick={() => patchCrop(DEFAULT_CROP)}
                      className="flex items-center gap-0.5 text-[10px] text-[#777777] hover:text-[#E59A3C] cursor-pointer"
                    >
                      <RotateCcw className="w-2.5 h-2.5" />
                      <span>{t.resetCrop}</span>
                    </button>
                  }
                >
                  <div className="grid grid-cols-2 gap-1.5">
                    <ScrubField
                      id="crop-top"
                      label={t.cropTop}
                      value={cropCfg.top}
                      min={0}
                      max={45}
                      step={0.5}
                      unit="%"
                      onChange={(val) => patchCrop({ top: val })}
                    />
                    <ScrubField
                      id="crop-bottom"
                      label={t.cropBottom}
                      value={cropCfg.bottom}
                      min={0}
                      max={45}
                      step={0.5}
                      unit="%"
                      onChange={(val) => patchCrop({ bottom: val })}
                    />
                    <ScrubField
                      id="crop-left"
                      label={t.cropLeft}
                      value={cropCfg.left}
                      min={0}
                      max={45}
                      step={0.5}
                      unit="%"
                      onChange={(val) => patchCrop({ left: val })}
                    />
                    <ScrubField
                      id="crop-right"
                      label={t.cropRight}
                      value={cropCfg.right}
                      min={0}
                      max={45}
                      step={0.5}
                      unit="%"
                      onChange={(val) => patchCrop({ right: val })}
                    />
                  </div>
                </InspectorSection>
              );
            })()}

            {/* COLLAPSIBLE ACTIVE PLUGINS ON CLIP (Visual Clips when active) */}
            {selectedClip.type !== 'audio' && activeClipPlugins.length > 0 && (
              <InspectorSection
                testId="inspector-active-plugins-section"
                title={t.activePluginsSection}
                isOpen={pluginsOpen}
                onToggle={() => setPluginsOpen((v) => !v)}
                summary={`${activeClipPlugins.length}`}
              >
                <div className="space-y-1">
                  {activeClipPlugins.map((plug) => (
                    <div
                      key={plug.id}
                      data-testid={`inspector-active-plugin-${plug.id}`}
                      className="flex items-center justify-between gap-2 px-2 py-1 rounded-xs bg-white dark:bg-[#131313] border border-[#D4D4D4] dark:border-[#2A2A2A]"
                    >
                      <div className="flex items-center gap-1.5 min-w-0">
                        <Puzzle className="w-3 h-3 text-[#B96F12] dark:text-[#E59A3C] shrink-0" />
                        <span className="text-[11px] font-medium text-[#1A1A1A] dark:text-[#E2E2E2] truncate">
                          {plug.name}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => onTogglePluginOnSelectedClip(plug.id)}
                        aria-label={`${t.removeFromClip} ${plug.name}`}
                        title={t.removeFromClip}
                        className="p-0.5 text-[#777777] hover:text-red-500 shrink-0 cursor-pointer"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </div>
                  ))}
                </div>
              </InspectorSection>
            )}

            {/* COLLAPSIBLE TIMING & SPEED (Balanced 2×2 Grid — Zero Empty Slots) */}
            <InspectorSection
              title={t.timingSection}
              isOpen={timingOpen}
              onToggle={() => setTimingOpen((v) => !v)}
              summary={`${selectedClip.startTime}s · ${selectedClip.duration}s`}
            >
              <div className="grid grid-cols-2 gap-1.5">
                <ScrubField
                  id="timing-start"
                  label={t.startTime}
                  value={selectedClip.startTime}
                  min={0}
                  max={60}
                  step={0.05}
                  unit="s"
                  onChange={(val) =>
                    onUpdateClip(selectedClip.id, (c) => ({ ...c, startTime: val }))
                  }
                />
                <ScrubField
                  id="timing-duration"
                  label={t.duration}
                  value={selectedClip.duration}
                  min={0.2}
                  max={30}
                  step={0.05}
                  unit="s"
                  onChange={(val) =>
                    onUpdateClip(selectedClip.id, (c) => ({ ...c, duration: val }))
                  }
                />
                {(selectedClip.type === 'video' || selectedClip.type === 'audio') && (
                  <>
                    <div
                      title={`${t.endTime}: ${endTimeVal}s`}
                      className="flex items-center justify-between gap-1 px-1.5 py-1 rounded-xs bg-[#EAEAEA]/70 dark:bg-[#141414] border border-[#DADADA] dark:border-[#242424] overflow-hidden"
                    >
                      <span className="text-[10px] font-medium text-[#707070] dark:text-[#787878] truncate">
                        {t.endTime}
                      </span>
                      <div className="flex items-center gap-0.5 shrink-0">
                        <span className="text-[11px] font-mono-tabular text-[#444444] dark:text-[#AAAAAA]">
                          {endTimeVal}
                        </span>
                        <span className="text-[9px] text-[#888888]">s</span>
                      </div>
                    </div>
                    <ScrubField
                      id="timing-speed"
                      label={t.speed}
                      value={selectedClip.speed}
                      min={0.25}
                      max={4}
                      step={0.05}
                      unit="x"
                      onChange={(val) =>
                        onUpdateClip(selectedClip.id, (c) => ({ ...c, speed: val }))
                      }
                    />
                  </>
                )}
              </div>
            </InspectorSection>

            {/* COLLAPSIBLE TRANSITIONS (Visual Clips Only — Fixed double 's' bug & localized easing) */}
            {selectedClip.type !== 'audio' && (
              <InspectorSection
                testId="inspector-transitions-section"
                title={t.transitionSection}
                isOpen={transitionsOpen}
                onToggle={() => setTransitionsOpen((v) => !v)}
                summary={
                  selectedClip.transitionIn === 'none' && selectedClip.transitionOut === 'none'
                    ? locale === 'id'
                      ? 'Tidak Ada'
                      : 'None'
                    : `${getTransitionShortName(selectedClip.transitionIn)} / ${getTransitionShortName(selectedClip.transitionOut)}`
                }
              >
                <div className="grid grid-cols-2 gap-1.5">
                  <select
                    aria-label={t.transitionIn}
                    value={selectedClip.transitionIn}
                    onChange={(e) =>
                      onUpdateClip(selectedClip.id, (c) => ({
                        ...c,
                        transitionIn: e.target.value as TransitionType,
                        transitionInDuration:
                          e.target.value === 'none'
                            ? 0
                            : Math.max(0.35, c.transitionInDuration),
                      }))
                    }
                    className="text-[11px] px-1.5 py-1 rounded-xs bg-white dark:bg-[#131313] border border-[#D4D4D4] dark:border-[#2A2A2A] text-[#1A1A1A] dark:text-[#E2E2E2]"
                  >
                    {TRANSITION_PRESETS.map((tr) => (
                      <option key={tr.id} value={tr.id}>
                        {locale === 'id' ? tr.nameId : tr.nameEn}
                      </option>
                    ))}
                    {enabledTransitionPlugins.map((plug) => (
                      <option key={plug.id} value={`plugin:${plug.id}`}>
                        {plug.name} (.rcplug)
                      </option>
                    ))}
                  </select>

                  <select
                    aria-label={t.transitionOut}
                    value={selectedClip.transitionOut}
                    onChange={(e) =>
                      onUpdateClip(selectedClip.id, (c) => ({
                        ...c,
                        transitionOut: e.target.value as TransitionType,
                        transitionOutDuration:
                          e.target.value === 'none'
                            ? 0
                            : Math.max(0.35, c.transitionOutDuration),
                      }))
                    }
                    className="text-[11px] px-1.5 py-1 rounded-xs bg-white dark:bg-[#131313] border border-[#D4D4D4] dark:border-[#2A2A2A] text-[#1A1A1A] dark:text-[#E2E2E2]"
                  >
                    {TRANSITION_PRESETS.map((tr) => (
                      <option key={tr.id} value={tr.id}>
                        {locale === 'id' ? tr.nameId : tr.nameEn}
                      </option>
                    ))}
                    {enabledTransitionPlugins.map((plug) => (
                      <option key={plug.id} value={`plugin:${plug.id}`}>
                        {plug.name} (.rcplug)
                      </option>
                    ))}
                  </select>

                  <ScrubField
                    id="inspector-trans-in-dur"
                    label={t.transitionIn}
                    value={selectedClip.transitionInDuration}
                    min={0}
                    max={3}
                    step={0.05}
                    unit="s"
                    onChange={(val) =>
                      onUpdateClip(selectedClip.id, (c) => ({ ...c, transitionInDuration: val }))
                    }
                  />

                  <ScrubField
                    id="inspector-trans-out-dur"
                    label={t.transitionOut}
                    value={selectedClip.transitionOutDuration}
                    min={0}
                    max={3}
                    step={0.05}
                    unit="s"
                    onChange={(val) =>
                      onUpdateClip(selectedClip.id, (c) => ({ ...c, transitionOutDuration: val }))
                    }
                  />
                </div>

                <select
                  aria-label={t.easingCurve}
                  value={selectedClip.transitionEasing}
                  onChange={(e) =>
                    onUpdateClip(selectedClip.id, (c) => ({
                      ...c,
                      transitionEasing: e.target.value as EasingType,
                    }))
                  }
                  className="w-full text-[11px] px-2 py-1 rounded-xs bg-white dark:bg-[#131313] border border-[#D4D4D4] dark:border-[#2A2A2A] text-[#1A1A1A] dark:text-[#E2E2E2]"
                >
                  <option value="linear">{locale === 'id' ? 'Linear (Konstan)' : 'Linear'}</option>
                  <option value="ease-in-out">
                    {locale === 'id' ? 'Halus (Ease In-Out)' : 'Cubic Ease In-Out'}
                  </option>
                  <option value="cubic-out">
                    {locale === 'id' ? 'Melandai (Cubic Out)' : 'Cubic Ease Out'}
                  </option>
                  <option value="expo-out">
                    {locale === 'id' ? 'Cepat Halus (Expo Out)' : 'Exponential Snap Out'}
                  </option>
                </select>
              </InspectorSection>
            )}

            {/* COLLAPSIBLE CLIP TAGS & NOTES (Clean human label, collapsed by default) */}
            <InspectorSection
              testId="inspector-semantic-section"
              title={t.clipTagsSection}
              isOpen={tagsOpen}
              onToggle={() => setTagsOpen((v) => !v)}
              summary={getRoleSummary(selectedClip.semanticRole)}
              divider={false}
            >
              <label className="block space-y-1">
                <span className="text-[10px] font-medium text-[#666666] dark:text-[#8E8E8E]">
                  {locale === 'id' ? 'Peran Klip' : 'Clip Role'}
                </span>
                <select
                  data-testid="inspector-semantic-role"
                  aria-label={t.semanticRoleLabel}
                  value={selectedClip.semanticRole ?? ''}
                  onChange={(e) => {
                    const val = e.target.value as ClipSemanticRole | '';
                    onUpdateClip(selectedClip.id, (c) => ({
                      ...c,
                      semanticRole: val || undefined,
                    }));
                  }}
                  className="w-full text-[11px] px-2 py-1 rounded-xs bg-white dark:bg-[#131313] border border-[#D4D4D4] dark:border-[#2A2A2A] text-[#1A1A1A] dark:text-[#E2E2E2]"
                >
                  <option value="">{t.semanticRoleNone}</option>
                  {CLIP_SEMANTIC_ROLES.map((role) => (
                    <option key={role.value} value={role.value}>
                      {locale === 'id' ? role.labelId : role.labelEn}
                    </option>
                  ))}
                </select>
              </label>

              <label className="block space-y-1">
                <span className="text-[10px] font-medium text-[#666666] dark:text-[#8E8E8E]">
                  {locale === 'id' ? 'Catatan Edit' : 'Editorial Notes'}
                </span>
                <input
                  type="text"
                  data-testid="inspector-agent-notes"
                  aria-label={t.agentNotesLabel}
                  value={selectedClip.agentNotes ?? ''}
                  placeholder={t.agentNotesPlaceholder}
                  onChange={(e) => {
                    const nextVal = e.target.value;
                    onUpdateClip(selectedClip.id, (c) => ({
                      ...c,
                      agentNotes: nextVal || undefined,
                    }));
                  }}
                  className="w-full text-[11px] px-2 py-1 rounded-xs bg-white dark:bg-[#131313] border border-[#D4D4D4] dark:border-[#2A2A2A] text-[#1A1A1A] dark:text-[#E2E2E2] placeholder:text-[#888888] outline-none focus:border-[#E59A3C]"
                />
              </label>
            </InspectorSection>
          </>
        )}
      </div>
    </aside>
  );
};
