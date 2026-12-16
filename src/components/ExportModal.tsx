import React, { useEffect, useMemo, useState } from 'react';
import {
  Camera,
  Check,
  Download,
  FileCode2,
  Film,
  LayoutTemplate,
  Subtitles,
  X,
} from 'lucide-react';
import type { InOutRange, ProjectDocument } from '../types/editor';
import type { Translations } from '../data/i18n';
import { RESOLUTION_PRESETS } from '../data/presets';
import {
  computeRenderPlan,
  EXPORT_QUALITY_SPECS,
  hasUsableInOutRange,
  type ExportQualityPreset,
  type ExportRangeMode,
} from '../engine/exportEstimator';

export interface RenderVideoOptions {
  startTime: number;
  endTime: number;
  videoBitsPerSecond: number;
}

interface ExportModalProps {
  open: boolean;
  initialTab?: 'video' | 'files';
  onClose: () => void;
  project: ProjectDocument;
  totalDuration: number;
  inOutRange: InOutRange;
  onDownloadProjectFile: () => void;
  onDownloadTemplateFile: (templateName: string) => void;
  onExportSrt: () => void;
  onExportVtt: () => void;
  onExportFramePng: () => void;
  onRenderWebmVideo: (
    onProgress: (pct: number) => void,
    options: RenderVideoOptions
  ) => Promise<void>;
  t: Translations;
}

export const ExportModal: React.FC<ExportModalProps> = ({
  open,
  initialTab = 'video',
  onClose,
  project,
  totalDuration,
  inOutRange,
  onDownloadProjectFile,
  onDownloadTemplateFile,
  onExportSrt,
  onExportVtt,
  onExportFramePng,
  onRenderWebmVideo,
  t,
}) => {
  const [tab, setTab] = useState<'video' | 'files'>(initialTab);
  const [rangeMode, setRangeMode] = useState<ExportRangeMode>('full');
  const [quality, setQuality] = useState<ExportQualityPreset>('balanced');
  const [templateName, setTemplateName] = useState(`${project.name} Template`);
  const [isRendering, setIsRendering] = useState(false);
  const [renderPct, setRenderPct] = useState(0);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const hasInOut = useMemo(
    () => hasUsableInOutRange(inOutRange, totalDuration),
    [inOutRange, totalDuration]
  );

  const wasOpenRef = React.useRef(false);

  useEffect(() => {
    if (open && !wasOpenRef.current) {
      setTab(initialTab);
      setTemplateName(`${project.name} Template`);
      setStatusMessage(null);
      setRangeMode(hasInOut ? 'inout' : 'full');
    }
    wasOpenRef.current = open;
  }, [open, initialTab, project.name, hasInOut]);

  const renderPlan = useMemo(
    () =>
      computeRenderPlan({
        totalDuration,
        inOutRange,
        rangeMode,
        quality,
      }),
    [totalDuration, inOutRange, rangeMode, quality]
  );

  if (!open) return null;

  const resolution =
    RESOLUTION_PRESETS.find((r) => r.id === project.settings.resolutionId) ??
    RESOLUTION_PRESETS[0];
  const isTimelineEmpty = project.clips.length === 0;

  const handleStartRender = async () => {
    if (isTimelineEmpty) return;
    setIsRendering(true);
    setRenderPct(0);
    setStatusMessage(null);
    try {
      await onRenderWebmVideo((pct) => setRenderPct(pct), {
        startTime: renderPlan.startTime,
        endTime: renderPlan.endTime,
        videoBitsPerSecond: renderPlan.videoBitsPerSecond,
      });
      setStatusMessage('OK');
    } catch (err) {
      setStatusMessage(err instanceof Error ? err.message : 'Render error');
    } finally {
      setIsRendering(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={t.exportModalTitle}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-xl rounded border border-[#CCCCCC] dark:border-[#2E2E2E] bg-[#F7F7F7] dark:bg-[#191919] shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="h-10 px-4 flex items-center justify-between border-b border-[#DCDCDC] dark:border-[#282828] bg-[#EFEFEF] dark:bg-[#151515]">
          <h2 className="text-xs font-semibold text-[#161616] dark:text-[#EBEBEB]">
            {t.exportModalTitle}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label={`${t.close} ${t.exportModalTitle}`}
            className="p-1 rounded text-[#666666] dark:text-[#999999] hover:text-[#111111] dark:hover:text-[#F0F0F0] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Focused Two-Tab Strip: Render Video (Default) | Project & Template */}
        <div className="px-4 pt-2 flex items-center gap-1 border-b border-[#DCDCDC] dark:border-[#262626] bg-[#F3F3F3] dark:bg-[#171717]">
          {(
            [
              { id: 'video', label: t.exportTabVideo },
              { id: 'files', label: t.exportTabFiles },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              data-testid={`export-tab-${item.id}`}
              onClick={() => setTab(item.id)}
              className={`px-3 py-1.5 text-xs font-medium border-b-2 -mb-px transition-colors whitespace-nowrap cursor-pointer ${
                tab === item.id
                  ? 'border-[#E59A3C] text-[#111111] dark:text-[#F2F2F2]'
                  : 'border-transparent text-[#666666] dark:text-[#8E8E8E] hover:text-[#111111] dark:hover:text-[#DCDCDC]'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        {/* Body */}
        <div className="p-5 space-y-4">
          {tab === 'video' && (
            <div className="space-y-4" data-testid="export-video-pane">
              <div className="space-y-1">
                <div className="flex items-center gap-2 text-xs font-semibold text-[#161616] dark:text-[#EAEAEA]">
                  <Film className="w-4 h-4 text-[#B96F12] dark:text-[#E59A3C]" />
                  <span>{t.renderVideoTitle}</span>
                </div>
                <p className="text-xs text-[#606060] dark:text-[#8E8E8E] leading-relaxed">
                  {t.renderVideoDesc}
                </p>
              </div>

              {/* Render Range Selector (Full Timeline vs In-Out Range) */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-[11px] font-semibold text-[#333333] dark:text-[#CCCCCC]">
                  <span>{t.exportRangeLabel}</span>
                  <span className="font-mono-tabular text-[10px] font-normal text-[#6E6E6E] dark:text-[#8A8A8A]">
                    {renderPlan.startTime.toFixed(1)}s – {renderPlan.endTime.toFixed(1)}s
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    data-testid="export-range-full"
                    onClick={() => setRangeMode('full')}
                    className={`py-1.5 px-2.5 rounded text-xs font-medium border transition-colors cursor-pointer ${
                      renderPlan.effectiveRangeMode === 'full'
                        ? 'border-[#E59A3C] bg-[#E59A3C]/12 text-[#111111] dark:text-[#F5F5F5]'
                        : 'border-[#CCCCCC] dark:border-[#2E2E2E] bg-white dark:bg-[#141414] text-[#555555] dark:text-[#9A9A9A]'
                    }`}
                  >
                    {t.exportRangeFull}
                  </button>
                  <button
                    type="button"
                    data-testid="export-range-inout"
                    disabled={!hasInOut}
                    onClick={() => setRangeMode('inout')}
                    className={`py-1.5 px-2.5 rounded text-xs font-medium border transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed ${
                      renderPlan.effectiveRangeMode === 'inout'
                        ? 'border-[#E59A3C] bg-[#E59A3C]/12 text-[#111111] dark:text-[#F5F5F5]'
                        : 'border-[#CCCCCC] dark:border-[#2E2E2E] bg-white dark:bg-[#141414] text-[#555555] dark:text-[#9A9A9A]'
                    }`}
                  >
                    {t.exportRangeInOut}
                  </button>
                </div>
                {!hasInOut && (
                  <p className="text-[10px] text-[#707070] dark:text-[#7E7E7E]">
                    {t.exportRangeNoInOutHint}
                  </p>
                )}
              </div>

              {/* Quality / Bitrate Selector */}
              <div className="space-y-1.5">
                <div className="text-[11px] font-semibold text-[#333333] dark:text-[#CCCCCC]">
                  {t.exportQualityLabel}
                </div>
                <div className="grid grid-cols-3 gap-1.5">
                  {(
                    [
                      { id: 'high', label: t.exportQualityHigh },
                      { id: 'balanced', label: t.exportQualityBalanced },
                      { id: 'compact', label: t.exportQualityCompact },
                    ] as Array<{ id: ExportQualityPreset; label: string }>
                  ).map((q) => (
                    <button
                      key={q.id}
                      type="button"
                      data-testid={`export-quality-${q.id}`}
                      onClick={() => setQuality(q.id)}
                      className={`py-1.5 px-2 rounded text-left border transition-colors cursor-pointer ${
                        quality === q.id
                          ? 'border-[#E59A3C] bg-[#E59A3C]/12 text-[#111111] dark:text-[#F5F5F5]'
                          : 'border-[#CCCCCC] dark:border-[#2E2E2E] bg-white dark:bg-[#141414] text-[#555555] dark:text-[#9A9A9A]'
                      }`}
                    >
                      <div className="text-[11px] font-medium truncate">{q.label}</div>
                      <div className="text-[10px] font-mono-tabular text-[#777777] dark:text-[#868686] mt-0.5">
                        {EXPORT_QUALITY_SPECS[q.id].bitrateLabel}
                      </div>
                    </button>
                  ))}
                </div>
              </div>

              {/* Master Readout Grid */}
              <div className="grid grid-cols-4 gap-2 text-xs font-mono-tabular p-3 rounded bg-white dark:bg-[#131313] border border-[#D4D4D4] dark:border-[#2A2A2A]">
                <div>
                  <div className="text-[10px] text-[#777777]">Master</div>
                  <div className="font-semibold text-[#161616] dark:text-[#EAEAEA]">
                    {resolution.width}×{resolution.height}
                  </div>
                </div>
                <div>
                  <div className="text-[10px] text-[#777777]">FPS</div>
                  <div className="font-semibold text-[#161616] dark:text-[#EAEAEA]">
                    {project.settings.fps} fps
                  </div>
                </div>
                <div>
                  <div className="text-[10px] text-[#777777]">{t.exportDurationLabel}</div>
                  <div className="font-semibold text-[#161616] dark:text-[#EAEAEA]">
                    {renderPlan.durationSec.toFixed(1)}s
                  </div>
                </div>
                <div>
                  <div className="text-[10px] text-[#777777]">{t.exportEstSizeLabel}</div>
                  <div
                    data-testid="export-estimated-size"
                    className="font-semibold text-[#161616] dark:text-[#EAEAEA]"
                  >
                    ~{renderPlan.estimatedMb.toFixed(1)} MB
                  </div>
                </div>
              </div>

              {isTimelineEmpty && (
                <p className="text-xs text-[#B96F12] dark:text-[#E59A3C]">
                  {t.exportEmptyTimelineWarning}
                </p>
              )}

              {isRendering && (
                <div className="space-y-1.5">
                  <div className="flex justify-between text-xs font-mono-tabular text-[#555555] dark:text-[#BBBBBB]">
                    <span>{t.renderingProgress}</span>
                    <span>{Math.round(renderPct)}%</span>
                  </div>
                  <div className="h-1.5 rounded-full bg-[#DCDCDC] dark:bg-[#282828] overflow-hidden">
                    <div
                      className="h-full bg-[#E59A3C] transition-all"
                      style={{ width: `${renderPct}%` }}
                    />
                  </div>
                </div>
              )}

              {statusMessage === 'OK' && (
                <div className="flex items-center gap-2 text-xs text-[#2E7D4F] dark:text-[#6EE7A0]">
                  <Check className="w-4 h-4" />
                  <span>{t.exportRenderSuccess}</span>
                </div>
              )}

              {statusMessage && statusMessage !== 'OK' && (
                <div className="text-xs text-red-600 dark:text-red-400">{statusMessage}</div>
              )}

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  data-testid="btn-start-render"
                  disabled={isRendering || isTimelineEmpty}
                  onClick={handleStartRender}
                  className="flex-1 inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded text-xs font-semibold bg-[#222222] text-white dark:bg-[#E59A3C] dark:text-[#111111] hover:opacity-90 disabled:opacity-45 disabled:cursor-not-allowed transition-opacity cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>{t.startRenderBtn}</span>
                </button>
                <button
                  type="button"
                  onClick={onExportFramePng}
                  className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded text-xs font-medium border border-[#CCCCCC] dark:border-[#303030] text-[#2A2A2A] dark:text-[#D5D5D5] hover:bg-[#EAEAEA] dark:hover:bg-[#242424] transition-colors cursor-pointer"
                >
                  <Camera className="w-3.5 h-3.5" />
                  <span>{t.exportFramePng}</span>
                </button>
              </div>
            </div>
          )}

          {tab === 'files' && (
            <div className="space-y-3.5" data-testid="export-files-pane">
              {/* Separate Edit Project File (.rcproj) */}
              <div className="p-4 rounded border border-[#D4D4D4] dark:border-[#2A2A2A] bg-white dark:bg-[#141414] space-y-2.5">
                <div className="flex items-center gap-2 text-xs font-semibold text-[#161616] dark:text-[#EAEAEA]">
                  <FileCode2 className="w-4 h-4 text-[#777777] dark:text-[#9A9A9A]" />
                  <span>{t.projectFileCardTitle}</span>
                </div>
                <p className="text-xs text-[#606060] dark:text-[#8E8E8E] leading-relaxed">
                  {t.projectFileCardDesc}
                </p>
                <button
                  type="button"
                  onClick={onDownloadProjectFile}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded text-xs font-semibold bg-[#222222] text-white hover:bg-[#333333] dark:bg-[#2C2C2C] dark:text-[#F0F0F0] dark:hover:bg-[#383838] transition-colors cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>{t.downloadProjectBtn}</span>
                </button>
              </div>

              {/* Separate Reusable Template File (.rctpl) */}
              <div className="p-4 rounded border border-[#D4D4D4] dark:border-[#2A2A2A] bg-white dark:bg-[#141414] space-y-2.5">
                <div className="flex items-center gap-2 text-xs font-semibold text-[#161616] dark:text-[#EAEAEA]">
                  <LayoutTemplate className="w-4 h-4 text-[#B96F12] dark:text-[#E59A3C]" />
                  <span>{t.templateFileCardTitle}</span>
                </div>
                <p className="text-xs text-[#606060] dark:text-[#8E8E8E] leading-relaxed">
                  {t.templateFileCardDesc}
                </p>
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={templateName}
                    onChange={(e) => setTemplateName(e.target.value)}
                    placeholder={t.templateNamePlaceholder}
                    className="flex-1 text-xs px-2.5 py-1.5 rounded bg-[#F7F7F7] dark:bg-[#101010] border border-[#CCCCCC] dark:border-[#303030] text-[#161616] dark:text-[#EAEAEA] outline-none focus:border-[#E59A3C]"
                  />
                  <button
                    type="button"
                    onClick={() =>
                      onDownloadTemplateFile(templateName.trim() || `${project.name} Template`)
                    }
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded text-xs font-semibold bg-[#222222] text-white dark:bg-[#E59A3C] dark:text-[#111111] hover:opacity-90 transition-opacity whitespace-nowrap cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>{t.downloadTemplateBtn}</span>
                  </button>
                </div>
              </div>

              {/* Subtitle Track Export (.srt / .vtt) */}
              <div className="p-4 rounded border border-[#D4D4D4] dark:border-[#2A2A2A] bg-white dark:bg-[#141414] space-y-2.5">
                <div className="flex items-center gap-2 text-xs font-semibold text-[#161616] dark:text-[#EAEAEA]">
                  <Subtitles className="w-4 h-4 text-[#2E7D5E] dark:text-[#66B293]" />
                  <span>{t.subtitleExportCardTitle}</span>
                </div>
                <p className="text-xs text-[#606060] dark:text-[#8E8E8E] leading-relaxed">
                  {t.subtitleExportCardDesc}
                </p>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    data-testid="modal-export-srt"
                    onClick={onExportSrt}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded text-xs font-semibold border border-[#CCCCCC] dark:border-[#323232] bg-[#F4F4F4] dark:bg-[#222222] text-[#1A1A1A] dark:text-[#EAEAEA] hover:border-[#E59A3C] transition-colors cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>{t.exportSrtBtn}</span>
                  </button>
                  <button
                    type="button"
                    data-testid="modal-export-vtt"
                    onClick={onExportVtt}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded text-xs font-semibold border border-[#CCCCCC] dark:border-[#323232] bg-[#F4F4F4] dark:bg-[#222222] text-[#1A1A1A] dark:text-[#EAEAEA] hover:border-[#E59A3C] transition-colors cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>{t.exportVttBtn}</span>
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
