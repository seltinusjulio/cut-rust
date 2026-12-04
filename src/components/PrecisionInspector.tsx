import React, { useEffect, useRef } from 'react';
import { RotateCcw, Settings, Upload } from 'lucide-react';
import type {
  Clip,
  ColorGradeConfig,
  EasingType,
  RcPlugin,
  Locale,
  MediaAsset,
  TextAnimationType,
  TransformConfig,
  TransitionType,
} from '../types/editor';
import type { Translations } from '../data/i18n';
import {
  DEFAULT_COLOR_GRADE,
  DEFAULT_TRANSFORM,
  TRANSITION_PRESETS,
} from '../data/presets';
import { BUILTIN_LUTS } from '../engine/lutParser';
import { clamp, roundPrecision } from '../engine/timecode';
import { computeWheelNumericStep } from '../engine/shortcuts';

export interface RgbHistogramData {
  r: number[];
  g: number[];
  b: number[];
}

interface PrecisionInspectorProps {
  widthPx: number;
  selectedClip: Clip | null;
  media: MediaAsset[];
  plugins: RcPlugin[];
  histogram: RgbHistogramData | null;
  locale: Locale;
  t: Translations;
  onUpdateClip: (clipId: string, updater: (clip: Clip) => Clip) => void;
  onReplaceClipWithLocalFile: (clipId: string, file: File) => void;
  onImportCubeLut: (file: File) => void;
  onOpenSettings: () => void;
}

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
      className="flex items-center justify-between gap-1 px-1.5 py-1 rounded-xs bg-white dark:bg-[#131313] border border-[#D4D4D4] dark:border-[#2A2A2A] focus-within:border-[#E59A3C] overflow-hidden"
    >
      <label
        htmlFor={id}
        onPointerDown={handleScrubDown}
        title="Drag left/right or Shift+Scroll to scrub"
        className="text-[10px] font-medium text-[#666666] dark:text-[#888888] cursor-ew-resize select-none truncate"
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
          className="w-12 text-right text-[11px] font-mono-tabular bg-transparent text-[#161616] dark:text-[#EAEAEA] outline-none"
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
    const points = bins.map((v, i) => `${(i * step).toFixed(1)},${(h - clamp(v, 0, 1) * (h - 4)).toFixed(1)}`);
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
              <path d={buildPath(data.r)} fill="rgba(239, 68, 68, 0.35)" stroke="rgba(248, 113, 113, 0.85)" strokeWidth="1" />
              <path d={buildPath(data.g)} fill="rgba(34, 197, 94, 0.30)" stroke="rgba(74, 222, 128, 0.85)" strokeWidth="1" />
              <path d={buildPath(data.b)} fill="rgba(59, 130, 246, 0.35)" stroke="rgba(96, 165, 250, 0.85)" strokeWidth="1" />
            </>
          )}
        </svg>
      </div>
    </div>
  );
};

export const PrecisionInspector: React.FC<PrecisionInspectorProps> = ({
  widthPx,
  selectedClip,
  media,
  plugins,
  histogram,
  locale,
  t,
  onUpdateClip,
  onReplaceClipWithLocalFile,
  onImportCubeLut,
  onOpenSettings,
}) => {
  const replaceVideoRef = useRef<HTMLInputElement>(null);
  const cubeFileRef = useRef<HTMLInputElement>(null);

  const patchTransform = (patch: Partial<TransformConfig>) => {
    if (!selectedClip) return;
    onUpdateClip(selectedClip.id, (clip) => ({
      ...clip,
      transform: { ...clip.transform, ...patch },
    }));
  };

  const patchColorGrade = (patch: Partial<ColorGradeConfig>) => {
    if (!selectedClip || !selectedClip.colorGrade) return;
    onUpdateClip(selectedClip.id, (clip) => ({
      ...clip,
      colorGrade: { ...(clip.colorGrade ?? DEFAULT_COLOR_GRADE), ...patch },
    }));
  };

  const enabledTransitionPlugins = plugins.filter(
    (p) => p.enabled && p.category === 'transition'
  );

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

      <div className="h-8 shrink-0 px-3 flex items-center justify-between border-b border-[#DADADA] dark:border-[#242424] bg-[#EAEAEA] dark:bg-[#141414]">
        <h2 className="text-[11px] font-semibold text-[#1A1A1A] dark:text-[#E2E2E2] truncate">
          {selectedClip ? selectedClip.name : t.inspectorTitle}
        </h2>
        <span className="text-[9px] font-mono-tabular text-[#777777] uppercase shrink-0">
          {selectedClip ? selectedClip.type : '—'}
        </span>
      </div>

      <div className="flex-1 overflow-y-auto p-3 space-y-4">
        {!selectedClip ? (
          <div className="py-10 px-3 text-center space-y-3">
            <p className="text-xs text-[#666666] dark:text-[#868686] leading-relaxed">
              {t.openProjectSettingsHint}
            </p>
            <button
              type="button"
              onClick={onOpenSettings}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded text-xs font-medium border border-[#CCCCCC] dark:border-[#303030] text-[#2A2A2A] dark:text-[#CCCCCC] hover:bg-[#E4E4E4] dark:hover:bg-[#242424] cursor-pointer"
            >
              <Settings className="w-3.5 h-3.5" />
              <span>{t.openSettingsBtn}</span>
            </button>
          </div>
        ) : (
          <>
            {/* VIDEO SLOT SOURCE */}
            {selectedClip.type === 'video' && (
              <div className="space-y-2 pb-3 border-b border-[#DCDCDC] dark:border-[#262626]">
                <div className="text-[10px] font-semibold text-[#666666] dark:text-[#8E8E8E]">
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
                    {media.map((m) => (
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
              </div>
            )}

            {/* TEXT PROPERTIES */}
            {selectedClip.type === 'text' && selectedClip.text && (
              <div className="space-y-2.5 pb-3 border-b border-[#DCDCDC] dark:border-[#262626]">
                <h3 className="text-[10px] font-semibold text-[#666666] dark:text-[#8E8E8E]">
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
                    <option value="none">In: None</option>
                    <option value="fade">In: Fade</option>
                    <option value="slide-up">In: Slide Up</option>
                    <option value="slide-left">In: Slide Left</option>
                    <option value="pop-scale">In: Pop</option>
                    <option value="typewriter">In: Typewriter</option>
                    <option value="wipe">In: Wipe</option>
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
                    <option value="none">Out: None</option>
                    <option value="fade">Out: Fade</option>
                    <option value="slide-left">Out: Slide Left</option>
                  </select>
                </div>
              </div>
            )}

            {/* DEDICATED COLOR GRADING & 3D LUT + LIVE SCOPE + COLOR WHEELS */}
            {selectedClip.type === 'color' && selectedClip.colorGrade && (
              <div className="space-y-3 pb-3 border-b border-[#DCDCDC] dark:border-[#262626]">
                <RgbHistogramScope data={histogram} title={t.rgbScopeTitle} />

                <div className="flex items-center justify-between pt-1">
                  <h3 className="text-[10px] font-semibold text-[#666666] dark:text-[#8E8E8E]">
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

            {/* COMPACT PRECISION TRANSFORM (Video & Text) */}
            {selectedClip.type !== 'color' && (
              <div className="space-y-2 pb-3 border-b border-[#DCDCDC] dark:border-[#262626]">
                <div className="flex items-center justify-between">
                  <h3 className="text-[10px] font-semibold text-[#666666] dark:text-[#8E8E8E]">
                    {t.transformSection}
                  </h3>
                  <button
                    type="button"
                    onClick={() => patchTransform(DEFAULT_TRANSFORM)}
                    className="flex items-center gap-1 text-[10px] text-[#777777] hover:text-[#E59A3C] cursor-pointer"
                  >
                    <RotateCcw className="w-2.5 h-2.5" />
                    <span>{t.resetTransform}</span>
                  </button>
                </div>

                {/* 2-column paired scrubbable fields */}
                <div className="grid grid-cols-2 gap-1.5">
                  <ScrubField
                    id="transform-x"
                    label={t.posX}
                    value={selectedClip.transform.x}
                    min={-1920}
                    max={1920}
                    step={0.5}
                    unit="px"
                    onChange={(val) => patchTransform({ x: val })}
                  />
                  <ScrubField
                    id="transform-y"
                    label={t.posY}
                    value={selectedClip.transform.y}
                    min={-1080}
                    max={1080}
                    step={0.5}
                    unit="px"
                    onChange={(val) => patchTransform({ y: val })}
                  />
                  <ScrubField
                    id="transform-scale"
                    label={t.scale}
                    value={selectedClip.transform.scale}
                    min={10}
                    max={300}
                    step={0.5}
                    unit="%"
                    onChange={(val) => patchTransform({ scale: val })}
                  />
                  <ScrubField
                    id="transform-rotation"
                    label={t.rotation}
                    value={selectedClip.transform.rotation}
                    min={-180}
                    max={180}
                    step={0.1}
                    unit="°"
                    onChange={(val) => patchTransform({ rotation: val })}
                  />
                  <ScrubField
                    id="transform-opacity"
                    label={t.opacity}
                    value={selectedClip.transform.opacity}
                    min={0}
                    max={100}
                    step={1}
                    unit="%"
                    onChange={(val) => patchTransform({ opacity: val })}
                  />
                  {selectedClip.type === 'video' && (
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
                  )}
                </div>
              </div>
            )}

            {/* COMPACT TIMING */}
            <div className="space-y-2 pb-3 border-b border-[#DCDCDC] dark:border-[#262626]">
              <h3 className="text-[10px] font-semibold text-[#666666] dark:text-[#8E8E8E]">
                {t.timingSection}
              </h3>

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
                {selectedClip.type === 'video' && (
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
                )}
              </div>
            </div>

            {/* COMPACT TRANSITIONS */}
            <div className="space-y-2">
              <h3 className="text-[10px] font-semibold text-[#666666] dark:text-[#8E8E8E]">
                {t.transitionSection}
              </h3>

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
                  label={`${t.transitionIn} s`}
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
                  label={`${t.transitionOut} s`}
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
                <option value="linear">Linear</option>
                <option value="ease-in-out">Cubic Ease In-Out</option>
                <option value="cubic-out">Cubic Ease Out</option>
                <option value="expo-out">Exponential Snap Out</option>
              </select>
            </div>
          </>
        )}
      </div>
    </aside>
  );
};
