import React, { useEffect, useState } from 'react';
import {
  Camera,
  Check,
  Cpu,
  Download,
  FileCode2,
  Film,
  HardDrive,
  LayoutTemplate,
  Subtitles,
  X,
} from 'lucide-react';
import type { ProjectDocument } from '../types/editor';
import type { Translations } from '../data/i18n';
import { RESOLUTION_PRESETS } from '../data/presets';

interface ExportModalProps {
  open: boolean;
  onClose: () => void;
  project: ProjectDocument;
  onDownloadProjectFile: () => void;
  onDownloadTemplateFile: (templateName: string) => void;
  onExportSrt: () => void;
  onExportVtt: () => void;
  onExportFramePng: () => void;
  onRenderWebmVideo: (onProgress: (pct: number) => void) => Promise<void>;
  t: Translations;
}

export const ExportModal: React.FC<ExportModalProps> = ({
  open,
  onClose,
  project,
  onDownloadProjectFile,
  onDownloadTemplateFile,
  onExportSrt,
  onExportVtt,
  onExportFramePng,
  onRenderWebmVideo,
  t,
}) => {
  const [tab, setTab] = useState<'video' | 'files' | 'windows'>('files');
  const [templateName, setTemplateName] = useState(`${project.name} Template`);
  const [isRendering, setIsRendering] = useState(false);
  const [renderPct, setRenderPct] = useState(0);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setTemplateName(`${project.name} Template`);
      setStatusMessage(null);
    }
  }, [open, project.name]);

  if (!open) return null;

  const resolution =
    RESOLUTION_PRESETS.find((r) => r.id === project.settings.resolutionId) ??
    RESOLUTION_PRESETS[0];

  const handleStartRender = async () => {
    setIsRendering(true);
    setRenderPct(0);
    setStatusMessage(null);
    try {
      await onRenderWebmVideo((pct) => setRenderPct(pct));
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

        {/* Modal Tabs */}
        <div className="px-4 pt-2 flex items-center gap-1 border-b border-[#DCDCDC] dark:border-[#262626] bg-[#F3F3F3] dark:bg-[#171717]">
          {(
            [
              { id: 'files', label: t.exportTabFiles },
              { id: 'video', label: t.exportTabVideo },
              { id: 'windows', label: t.exportTabWindows },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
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
          {tab === 'files' && (
            <div className="space-y-3.5">
              {/* Separate Edit Project File (.kcproj) */}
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

              {/* Separate Reusable Template File (.kctpl) */}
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

          {tab === 'video' && (
            <div className="space-y-4">
              <div className="space-y-1">
                <div className="flex items-center gap-2 text-xs font-semibold text-[#161616] dark:text-[#EAEAEA]">
                  <Film className="w-4 h-4 text-[#B96F12] dark:text-[#E59A3C]" />
                  <span>{t.renderVideoTitle}</span>
                </div>
                <p className="text-xs text-[#606060] dark:text-[#8E8E8E] leading-relaxed">
                  {t.renderVideoDesc}
                </p>
              </div>

              <div className="grid grid-cols-3 gap-2 text-xs font-mono-tabular p-3 rounded bg-white dark:bg-[#131313] border border-[#D4D4D4] dark:border-[#2A2A2A]">
                <div>
                  <div className="text-[10px] text-[#777777]">Master</div>
                  <div className="font-semibold text-[#161616] dark:text-[#EAEAEA]">
                    {resolution.width}×{resolution.height}
                  </div>
                </div>
                <div>
                  <div className="text-[10px] text-[#777777]">Frame Rate</div>
                  <div className="font-semibold text-[#161616] dark:text-[#EAEAEA]">
                    {project.settings.fps} fps
                  </div>
                </div>
                <div>
                  <div className="text-[10px] text-[#777777]">Codec</div>
                  <div className="font-semibold text-[#161616] dark:text-[#EAEAEA]">
                    VP9 / WebM
                  </div>
                </div>
              </div>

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
                  <span>Render complete — .webm downloaded</span>
                </div>
              )}

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={isRendering}
                  onClick={handleStartRender}
                  className="flex-1 inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded text-xs font-semibold bg-[#222222] text-white dark:bg-[#E59A3C] dark:text-[#111111] hover:opacity-90 disabled:opacity-45 transition-opacity cursor-pointer"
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

          {tab === 'windows' && (
            <div className="space-y-3.5">
              <div className="space-y-1">
                <h3 className="text-xs font-semibold text-[#161616] dark:text-[#EAEAEA]">
                  {t.windowsReleaseTitle}
                </h3>
                <p className="text-xs text-[#606060] dark:text-[#8E8E8E] leading-relaxed">
                  {t.windowsReleaseDesc}
                </p>
              </div>

              <div className="space-y-2 text-xs">
                <div className="p-3 rounded border border-[#D4D4D4] dark:border-[#2A2A2A] bg-white dark:bg-[#141414] flex items-start gap-2.5">
                  <Cpu className="w-4 h-4 text-[#B96F12] dark:text-[#E59A3C] shrink-0 mt-0.5" />
                  <div>
                    <div className="font-semibold text-[#161616] dark:text-[#EAEAEA]">
                      {t.windowsGpuStackLabel}
                    </div>
                    <div className="text-[11px] font-mono-tabular text-[#666666] dark:text-[#888888] mt-0.5">
                      src-tauri/Cargo.toml · src-tauri/src/main.rs · src-tauri/src/gpu_pipeline.rs
                    </div>
                  </div>
                </div>

                <div className="p-3 rounded border border-[#D4D4D4] dark:border-[#2A2A2A] bg-white dark:bg-[#141414] flex items-start gap-2.5">
                  <HardDrive className="w-4 h-4 text-[#777777] dark:text-[#9A9A9A] shrink-0 mt-0.5" />
                  <div>
                    <div className="font-semibold text-[#161616] dark:text-[#EAEAEA]">
                      {t.windowsInstallerLabel}
                    </div>
                    <div className="text-[11px] font-mono-tabular text-[#666666] dark:text-[#888888] mt-0.5">
                      RustCut-Setup-x64.exe (NSIS) &amp; RustCut-x64.msi (WiX)
                    </div>
                  </div>
                </div>

                <div className="p-3 rounded border border-[#D4D4D4] dark:border-[#2A2A2A] bg-white dark:bg-[#141414] flex items-start gap-2.5">
                  <Download className="w-4 h-4 text-[#2E7D5E] dark:text-[#66B293] shrink-0 mt-0.5" />
                  <div>
                    <div className="font-semibold text-[#161616] dark:text-[#EAEAEA]">
                      {t.windowsPortableLabel}
                    </div>
                    <div className="text-[11px] font-mono-tabular text-[#666666] dark:text-[#888888] mt-0.5">
                      .github/workflows/release-windows.yml → main push/merge → GitHub Releases
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
