import React, { useState } from 'react';
import { Code2, Download, Monitor, ShieldCheck, Sliders, Wrench, X } from 'lucide-react';
import type {
  Locale,
  PreviewQuality,
  ProjectSettings,
  ResolutionPresetId,
  ThemeMode,
} from '../types/editor';
import type { Translations } from '../data/i18n';
import { RESOLUTION_PRESETS } from '../data/presets';

interface SettingsModalProps {
  open: boolean;
  onClose: () => void;
  locale: Locale;
  onChangeLocale: (locale: Locale) => void;
  theme: ThemeMode;
  onChangeTheme: (theme: ThemeMode) => void;
  settings: ProjectSettings;
  onUpdateSettings: (patch: Partial<ProjectSettings>) => void;
  onOpenSchemaModal?: () => void;
  onOpenAutomationDrawer?: () => void;
  onDownloadSchema?: () => void;
  t: Translations;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({
  open,
  onClose,
  locale,
  onChangeLocale,
  theme,
  onChangeTheme,
  settings,
  onUpdateSettings,
  onOpenSchemaModal,
  onOpenAutomationDrawer,
  onDownloadSchema,
  t,
}) => {
  const [tab, setTab] = useState<'general' | 'project' | 'performance' | 'integrations'>('general');

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={t.settingsModalTitle}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl h-[460px] rounded border border-[#CCCCCC] dark:border-[#2E2E2E] bg-[#F7F7F7] dark:bg-[#191919] shadow-2xl overflow-hidden flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="h-10 shrink-0 px-4 flex items-center justify-between border-b border-[#DCDCDC] dark:border-[#282828] bg-[#EFEFEF] dark:bg-[#151515]">
          <h2 className="text-xs font-semibold text-[#161616] dark:text-[#EBEBEB]">
            {t.settingsModalTitle}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label={`${t.close} ${t.settingsModalTitle}`}
            className="p-1 rounded text-[#666666] dark:text-[#999999] hover:text-[#111111] dark:hover:text-[#F0F0F0] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Left Sidebar + Content Pane */}
        <div className="flex-1 min-h-0 flex overflow-hidden">
          <nav
            aria-label="Settings sections"
            className="w-48 shrink-0 border-r border-[#DCDCDC] dark:border-[#262626] bg-[#EFEFEF] dark:bg-[#151515] p-2 space-y-1"
          >
            {(
              [
                { id: 'general', label: t.settingsTabGeneral, icon: <Sliders className="w-3.5 h-3.5 shrink-0" /> },
                { id: 'project', label: t.settingsTabProject, icon: <Monitor className="w-3.5 h-3.5 shrink-0" /> },
                { id: 'performance', label: t.settingsTabPerformance, icon: <Wrench className="w-3.5 h-3.5 shrink-0" /> },
                { id: 'integrations', label: t.settingsTabIntegrations, icon: <Code2 className="w-3.5 h-3.5 shrink-0" /> },
              ] as const
            ).map((item) => (
              <button
                key={item.id}
                type="button"
                data-testid={`settings-tab-${item.id}`}
                onClick={() => setTab(item.id)}
                className={`w-full flex items-center gap-2 px-2.5 py-2 rounded text-left text-xs font-medium whitespace-nowrap transition-colors cursor-pointer ${
                  tab === item.id
                    ? 'bg-white dark:bg-[#262626] text-[#111111] dark:text-[#F2F2F2]'
                    : 'text-[#5A5A5A] dark:text-[#9A9A9A] hover:bg-[#E4E4E4] dark:hover:bg-[#1F1F1F]'
                }`}
              >
                {item.icon}
                <span>{item.label}</span>
              </button>
            ))}
          </nav>

          <div className="flex-1 overflow-y-auto p-5 space-y-5">
            {tab === 'general' && (
              <div className="space-y-5">
                <div className="space-y-2">
                  <label
                    htmlFor="settings-language"
                    className="block text-xs font-semibold text-[#1A1A1A] dark:text-[#E8E8E8]"
                  >
                    {t.settingsLanguageLabel}
                  </label>
                  <select
                    id="settings-language"
                    value={locale}
                    onChange={(e) => onChangeLocale(e.target.value as Locale)}
                    className="w-full text-xs px-2.5 py-2 rounded bg-white dark:bg-[#121212] border border-[#CCCCCC] dark:border-[#303030] text-[#161616] dark:text-[#ECECEC] outline-none focus:border-[#E59A3C]"
                  >
                    <option value="id">Bahasa Indonesia</option>
                    <option value="en">English</option>
                  </select>
                </div>

                <div className="space-y-2">
                  <span className="block text-xs font-semibold text-[#1A1A1A] dark:text-[#E8E8E8]">
                    {t.settingsThemeLabel}
                  </span>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => onChangeTheme('dark')}
                      className={`py-2 px-3 rounded text-xs font-medium border transition-colors cursor-pointer ${
                        theme === 'dark'
                          ? 'border-[#E59A3C] bg-[#252525] text-[#F2F2F2]'
                          : 'border-[#CCCCCC] dark:border-[#2E2E2E] text-[#555555] dark:text-[#999999]'
                      }`}
                    >
                      {t.settingsThemeDark}
                    </button>
                    <button
                      type="button"
                      onClick={() => onChangeTheme('light')}
                      className={`py-2 px-3 rounded text-xs font-medium border transition-colors cursor-pointer ${
                        theme === 'light'
                          ? 'border-[#B96F12] bg-white text-[#111111]'
                          : 'border-[#CCCCCC] dark:border-[#2E2E2E] text-[#555555] dark:text-[#999999]'
                      }`}
                    >
                      {t.settingsThemeLight}
                    </button>
                  </div>
                </div>
              </div>
            )}

            {tab === 'project' && (
              <div className="space-y-5">
                <div className="space-y-2">
                  <label
                    htmlFor="settings-resolution"
                    className="block text-xs font-semibold text-[#1A1A1A] dark:text-[#E8E8E8]"
                  >
                    {t.resolutionLabel}
                  </label>
                  <select
                    id="settings-resolution"
                    value={settings.resolutionId}
                    onChange={(e) =>
                      onUpdateSettings({ resolutionId: e.target.value as ResolutionPresetId })
                    }
                    className="w-full text-xs px-2.5 py-2 rounded bg-white dark:bg-[#121212] border border-[#CCCCCC] dark:border-[#303030] text-[#161616] dark:text-[#ECECEC] outline-none focus:border-[#E59A3C]"
                  >
                    {RESOLUTION_PRESETS.map((res) => (
                      <option key={res.id} value={res.id}>
                        {res.label} ({res.aspectLabel})
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-2">
                  <span className="block text-xs font-semibold text-[#1A1A1A] dark:text-[#E8E8E8]">
                    {t.frameRateLabel}
                  </span>
                  <div className="grid grid-cols-3 gap-2">
                    {([24, 30, 60] as const).map((fpsVal) => (
                      <button
                        key={fpsVal}
                        type="button"
                        onClick={() => onUpdateSettings({ fps: fpsVal })}
                        className={`py-1.5 rounded text-xs font-mono-tabular font-semibold border transition-colors cursor-pointer ${
                          settings.fps === fpsVal
                            ? 'border-[#E59A3C] bg-[#E59A3C]/15 text-[#111111] dark:text-[#F5F5F5]'
                            : 'border-[#CCCCCC] dark:border-[#2E2E2E] text-[#555555] dark:text-[#9A9A9A]'
                        }`}
                      >
                        {fpsVal} fps
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-3 pt-2 border-t border-[#DCDCDC] dark:border-[#262626] text-xs">
                  <label className="flex items-center justify-between gap-2 cursor-pointer">
                    <span>{t.safeGuides}</span>
                    <input
                      type="checkbox"
                      checked={settings.showSafeGuides}
                      onChange={(e) => onUpdateSettings({ showSafeGuides: e.target.checked })}
                      className="accent-[#E59A3C] w-3.5 h-3.5"
                    />
                  </label>
                  <label className="flex items-center justify-between gap-2 cursor-pointer">
                    <span>{t.snapToggle}</span>
                    <input
                      type="checkbox"
                      checked={settings.snapEnabled}
                      onChange={(e) => onUpdateSettings({ snapEnabled: e.target.checked })}
                      className="accent-[#E59A3C] w-3.5 h-3.5"
                    />
                  </label>
                </div>
              </div>
            )}

            {tab === 'performance' && (
              <div className="space-y-5">
                <div className="space-y-2">
                  <span className="block text-xs font-semibold text-[#1A1A1A] dark:text-[#E8E8E8]">
                    {t.previewProxyLabel}
                  </span>
                  <div className="grid grid-cols-3 gap-2">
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
                        onClick={() => onUpdateSettings({ previewQuality: opt.id })}
                        className={`py-1.5 rounded text-xs font-medium border transition-colors cursor-pointer ${
                          settings.previewQuality === opt.id
                            ? 'border-[#E59A3C] bg-[#E59A3C]/15 text-[#111111] dark:text-[#F5F5F5]'
                            : 'border-[#CCCCCC] dark:border-[#2E2E2E] text-[#555555] dark:text-[#9A9A9A]'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="p-3 rounded border border-[#D4D4D4] dark:border-[#2A2A2A] bg-[#EFEFEF] dark:bg-[#141414] space-y-1.5 text-[11px] font-mono-tabular text-[#555555] dark:text-[#969696]">
                  <div className="font-semibold text-[#222222] dark:text-[#D8D8D8]">
                    {t.windowsReleaseTitle}
                  </div>
                  <div>GPU Backend: wgpu (DirectX 12 / Vulkan)</div>
                  <div>Plugin ABI: .rcplug v1.0 (WGSL + C-ABI cdylib)</div>
                  <div>Installers: RustCut-Setup-x64.exe (NSIS) · RustCut-x64.msi (WiX)</div>
                </div>
              </div>
            )}

            {tab === 'integrations' && (
              <div className="space-y-4">
                <div className="space-y-1">
                  <h3 className="text-xs font-semibold text-[#1A1A1A] dark:text-[#E8E8E8]">
                    {t.agentSchemaModalTitle}
                  </h3>
                  <p className="text-[11px] leading-relaxed text-[#5A5A5A] dark:text-[#9A9A9A]">
                    {t.settingsIntegrationsDesc}
                  </p>
                </div>

                <div className="p-3 rounded border border-[#D4D4D4] dark:border-[#2A2A2A] bg-[#EFEFEF] dark:bg-[#141414] space-y-1.5 text-[11px] font-mono-tabular text-[#555555] dark:text-[#969696]">
                  <div className="font-semibold text-[#222222] dark:text-[#D8D8D8]">
                    {t.agentTransportStatus}
                  </div>
                  <div>Protocol: rustcut-agent-v1 · v1.1.0</div>
                  <div>Schema: JSON Schema Draft 2020-12 (.rcproj)</div>
                </div>

                <div className="flex flex-wrap items-center gap-2 pt-1">
                  {onOpenSchemaModal && (
                    <button
                      type="button"
                      data-testid="btn-settings-open-schema"
                      onClick={() => {
                        onClose();
                        onOpenSchemaModal();
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded text-xs font-semibold bg-[#222222] text-white dark:bg-[#E59A3C] dark:text-[#111111] hover:opacity-90 cursor-pointer"
                    >
                      <Code2 className="w-3.5 h-3.5" />
                      <span>{t.settingsOpenSchemaBtn}</span>
                    </button>
                  )}
                  {onOpenAutomationDrawer && (
                    <button
                      type="button"
                      data-testid="btn-settings-open-drawer"
                      onClick={() => {
                        onClose();
                        onOpenAutomationDrawer();
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded text-xs font-medium border border-[#CCCCCC] dark:border-[#323232] bg-white dark:bg-[#1E1E1E] text-[#222222] dark:text-[#E0E0E0] hover:border-[#E59A3C] cursor-pointer"
                    >
                      <ShieldCheck className="w-3.5 h-3.5 text-[#2F8F83]" />
                      <span>{t.settingsOpenDrawerBtn}</span>
                    </button>
                  )}
                  {onDownloadSchema && (
                    <button
                      type="button"
                      data-testid="btn-settings-download-schema"
                      onClick={onDownloadSchema}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded text-xs font-medium border border-[#CCCCCC] dark:border-[#323232] bg-white dark:bg-[#1E1E1E] text-[#222222] dark:text-[#E0E0E0] hover:border-[#E59A3C] cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5 text-[#E59A3C]" />
                      <span>{t.agentDownloadSchemaBtn}</span>
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Footer */}
        <div className="h-11 shrink-0 px-4 flex items-center justify-end border-t border-[#DCDCDC] dark:border-[#282828] bg-[#EFEFEF] dark:bg-[#151515]">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-1.5 rounded text-xs font-semibold bg-[#222222] text-[#F5F5F5] dark:bg-[#E59A3C] dark:text-[#111111] hover:opacity-90 transition-opacity cursor-pointer"
          >
            {t.close}
          </button>
        </div>
      </div>
    </div>
  );
};
