import React, { useRef, useState } from 'react';
import {
  ArrowRight,
  ChevronDown,
  Clock,
  FilePlus2,
  FolderOpen,
  Layers,
  LayoutTemplate,
  Settings,
  Upload,
} from 'lucide-react';
import type { Locale, ResolutionPresetId, TemplateDocument } from '../types/editor';
import type { Translations } from '../data/i18n';
import { BLANK_PROJECT_PRESETS } from '../engine/exportEstimator';

export interface RecentProjectEntry {
  id: string;
  name: string;
  resolutionLabel: string;
  fps: number;
  updatedAt: string;
  templateOriginId?: string;
}

export interface DemoProjectEntry {
  id: string;
  name: string;
  meta: string;
}

interface OnboardingScreenProps {
  templates: TemplateDocument[];
  demoProjects: DemoProjectEntry[];
  recentProjects: RecentProjectEntry[];
  activeProjectName?: string;
  activeProjectHasUnsavedChanges?: boolean;
  onResumeActiveProject?: () => void;
  locale: Locale;
  t: Translations;
  onStartFromTemplate: (template: TemplateDocument) => void;
  onStartBlankProject: (resolutionId?: ResolutionPresetId, fps?: 24 | 30 | 60) => void;
  onOpenDemoProject: (projectId: string) => void;
  onOpenRecentProject: (entry: RecentProjectEntry) => void;
  onImportProjectFile: (file: File) => void;
  onImportTemplateFile: (file: File) => void;
  onOpenSettings: () => void;
}

export const OnboardingScreen: React.FC<OnboardingScreenProps> = ({
  templates,
  demoProjects,
  recentProjects,
  activeProjectName,
  activeProjectHasUnsavedChanges = false,
  onResumeActiveProject,
  locale,
  t,
  onStartFromTemplate,
  onStartBlankProject,
  onOpenDemoProject,
  onOpenRecentProject,
  onImportProjectFile,
  onImportTemplateFile,
  onOpenSettings,
}) => {
  const [selectedCategory, setSelectedCategory] = useState<'all' | TemplateDocument['category']>('all');
  const [blankPresetsOpen, setBlankPresetsOpen] = useState(false);
  const projInputRef = useRef<HTMLInputElement>(null);
  const tplInputRef = useRef<HTMLInputElement>(null);

  const filteredTemplates =
    selectedCategory === 'all'
      ? templates
      : templates.filter((tpl) => tpl.category === selectedCategory);

  const categories: Array<{ id: 'all' | TemplateDocument['category']; label: string }> = [
    { id: 'all', label: t.catAll },
    { id: 'homily', label: t.catHomily },
    { id: 'cinematic', label: t.catCinematic },
    { id: 'promo', label: t.catPromo },
    { id: 'broadcast', label: t.catBroadcast },
    { id: 'social', label: t.catSocial },
  ];

  const renderRecentSection = () => (
    <div className="space-y-2 pt-4 border-t border-[#D8D8D8] dark:border-[#252525]">
      <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[#666666] dark:text-[#8A8A8A]">
        <Clock className="w-3.5 h-3.5" />
        <span>{t.onboardingRecent}</span>
      </div>

      {recentProjects.length === 0 ? (
        <p className="text-[11px] text-[#7A7A7A] dark:text-[#6E6E6E] py-1">
          {t.onboardingNoRecent}
        </p>
      ) : (
        <div className="space-y-1">
          {recentProjects.map((entry) => (
            <button
              key={entry.id}
              type="button"
              onClick={() => onOpenRecentProject(entry)}
              className="w-full text-left px-2.5 py-2 rounded hover:bg-[#DFDFDF] dark:hover:bg-[#222222] transition-colors cursor-pointer"
            >
              <div className="text-xs font-medium text-[#1A1A1A] dark:text-[#E5E5E5] truncate">
                {entry.name}
              </div>
              <div className="text-[10px] font-mono-tabular text-[#6E6E6E] dark:text-[#848484] mt-0.5 truncate">
                {entry.resolutionLabel} · {entry.fps} fps
              </div>
            </button>
          ))}
        </div>
      )}
    </div>
  );

  const renderDemoSection = () =>
    demoProjects.length > 0 ? (
      <div className="space-y-2 pt-4 border-t border-[#D8D8D8] dark:border-[#252525]">
        <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[#666666] dark:text-[#8A8A8A]">
          <Layers className="w-3.5 h-3.5 text-[#B96F12] dark:text-[#E59A3C]" />
          <span>{t.onboardingDemoProjects}</span>
        </div>

        <div className="space-y-1">
          {demoProjects.map((demo) => (
            <button
              key={demo.id}
              type="button"
              data-testid={`demo-project-${demo.id}`}
              onClick={() => onOpenDemoProject(demo.id)}
              className="w-full text-left px-2.5 py-2 rounded hover:bg-[#DFDFDF] dark:hover:bg-[#222222] transition-colors cursor-pointer group"
            >
              <div className="text-xs font-medium text-[#1A1A1A] dark:text-[#E5E5E5] group-hover:text-[#B96F12] dark:group-hover:text-[#E59A3C] transition-colors truncate">
                {demo.name}
              </div>
              <div className="text-[10px] font-mono-tabular text-[#6E6E6E] dark:text-[#848484] mt-0.5 truncate">
                {demo.meta}
              </div>
            </button>
          ))}
        </div>
      </div>
    ) : null;

  return (
    <div className="h-screen w-screen flex flex-col bg-[#F2F2F2] dark:bg-[#121212] text-[#1A1A1A] dark:text-[#E2E2E2] select-none overflow-hidden">
      <input
        ref={projInputRef}
        type="file"
        accept=".rcproj,.kcproj,.json"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) onImportProjectFile(f);
          e.target.value = '';
        }}
      />
      <input
        ref={tplInputRef}
        type="file"
        accept=".rctpl,.kctpl,.json"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) onImportTemplateFile(f);
          e.target.value = '';
        }}
      />

      {/* Minimal Desktop Window Header */}
      <header className="h-11 shrink-0 px-5 flex items-center justify-between border-b border-[#DCDCDC] dark:border-[#242424] bg-[#EAEAEA] dark:bg-[#161616]">
        <div className="flex items-center gap-3">
          <span className="text-[13px] font-bold tracking-tight text-[#111111] dark:text-[#F0F0F0]">
            RustCut
          </span>
          <span className="text-xs text-[#777777] dark:text-[#6B6B6B]" aria-hidden="true">
            ·
          </span>
          <span className="text-xs text-[#666666] dark:text-[#8E8E8E]">
            {t.onboardingSubtitle}
          </span>
        </div>

        <button
          type="button"
          onClick={onOpenSettings}
          aria-label={t.menuSettings}
          className="flex items-center gap-1.5 px-2.5 py-1 rounded text-xs text-[#444444] dark:text-[#B5B5B5] hover:bg-[#DCDCDC] dark:hover:bg-[#242424] transition-colors cursor-pointer"
        >
          <Settings className="w-3.5 h-3.5" />
          <span>{t.menuSettings}</span>
        </button>
      </header>

      {/* Main Launcher Two-Pane Layout */}
      <main className="flex-1 min-h-0 flex overflow-hidden">
        {/* Left Navigation & Quick Actions Sidebar */}
        <aside className="w-64 shrink-0 border-r border-[#DCDCDC] dark:border-[#242424] bg-[#EBEBEB] dark:bg-[#171717] p-4 flex flex-col justify-between overflow-y-auto">
          <div className="space-y-5">
            {/* Resume Active Project Banner (when returning to Home from an open workspace) */}
            {activeProjectName && onResumeActiveProject && (
              <button
                type="button"
                data-testid="btn-resume-active-project"
                onClick={onResumeActiveProject}
                className="w-full text-left px-3 py-2.5 rounded border border-[#C98524]/70 dark:border-[#E59A3C]/65 bg-white dark:bg-[#211E19] hover:border-[#B96F12] dark:hover:border-[#E59A3C] transition-colors cursor-pointer group space-y-1"
              >
                <div className="flex items-center justify-between gap-2 text-[11px] font-semibold text-[#B96F12] dark:text-[#E59A3C]">
                  <span>{t.onboardingResumeActive}</span>
                  <ArrowRight className="w-3.5 h-3.5 shrink-0 transition-transform group-hover:translate-x-0.5" />
                </div>
                <div className="text-xs font-semibold text-[#161616] dark:text-[#F0F0F0] truncate">
                  {activeProjectName}
                </div>
                <div className="text-[10px] text-[#666666] dark:text-[#969696] truncate">
                  {activeProjectHasUnsavedChanges ? t.unsavedChangesLabel : t.onboardingResumeHint}
                </div>
              </button>
            )}

            {/* Primary Start Actions */}
            <div className="space-y-1.5">
              <button
                type="button"
                data-testid="btn-new-blank-project"
                aria-expanded={blankPresetsOpen}
                onClick={() => setBlankPresetsOpen((v) => !v)}
                className="w-full flex items-center justify-between gap-2 px-3 py-2 rounded text-xs font-semibold bg-white text-[#1A1A1A] border border-[#CCCCCC] hover:border-[#888888] dark:bg-[#232323] dark:text-[#EDEDED] dark:border-[#343434] dark:hover:border-[#E59A3C]/70 transition-colors cursor-pointer"
              >
                <span className="flex items-center gap-2.5 min-w-0">
                  <FilePlus2 className="w-4 h-4 shrink-0 text-[#B96F12] dark:text-[#E59A3C]" />
                  <span className="truncate">{t.onboardingNewProject}</span>
                </span>
                <ChevronDown
                  className={`w-3.5 h-3.5 shrink-0 text-[#777777] transition-transform ${
                    blankPresetsOpen ? 'rotate-180' : ''
                  }`}
                />
              </button>

              {blankPresetsOpen && (
                <div
                  data-testid="blank-project-preset-picker"
                  className="p-2 rounded border border-[#D4D4D4] dark:border-[#2C2C2C] bg-[#F6F6F6] dark:bg-[#1B1B1B] space-y-1.5"
                >
                  <div className="text-[10px] font-semibold text-[#666666] dark:text-[#8E8E8E] px-1">
                    {t.onboardingBlankPresetTitle}
                  </div>
                  <div className="grid grid-cols-2 gap-1.5">
                    {BLANK_PROJECT_PRESETS.map((preset) => (
                      <button
                        key={preset.id}
                        type="button"
                        data-testid={`blank-preset-${preset.resolutionId}`}
                        onClick={() => onStartBlankProject(preset.resolutionId, preset.fps)}
                        className="text-left p-2 rounded-xs border border-[#D4D4D4] dark:border-[#2E2E2E] bg-white dark:bg-[#141414] hover:border-[#B96F12] dark:hover:border-[#E59A3C] transition-colors cursor-pointer"
                      >
                        <div className="text-[11px] font-semibold text-[#181818] dark:text-[#EAEAEA] truncate">
                          {locale === 'id' ? preset.titleId : preset.titleEn}
                        </div>
                        <div className="text-[9px] font-mono-tabular text-[#6E6E6E] dark:text-[#888888] mt-0.5">
                          {preset.badge}
                        </div>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <button
                type="button"
                onClick={() => projInputRef.current?.click()}
                className="w-full flex items-center gap-2.5 px-3 py-2 rounded text-xs font-medium text-[#2A2A2A] dark:text-[#D0D0D0] hover:bg-[#DEDEDE] dark:hover:bg-[#222222] transition-colors cursor-pointer"
              >
                <FolderOpen className="w-4 h-4 shrink-0 text-[#666666] dark:text-[#888888]" />
                <span>{t.onboardingOpenProject}</span>
              </button>

              <button
                type="button"
                onClick={() => tplInputRef.current?.click()}
                className="w-full flex items-center gap-2.5 px-3 py-2 rounded text-xs font-medium text-[#2A2A2A] dark:text-[#D0D0D0] hover:bg-[#DEDEDE] dark:hover:bg-[#222222] transition-colors cursor-pointer"
              >
                <Upload className="w-4 h-4 shrink-0 text-[#666666] dark:text-[#888888]" />
                <span>{t.onboardingImportTemplate}</span>
              </button>
            </div>

            {/* Prioritize Recent Projects above Demo Projects once user has saved/opened work */}
            {recentProjects.length > 0 ? (
              <>
                {renderRecentSection()}
                {renderDemoSection()}
              </>
            ) : (
              <>
                {renderDemoSection()}
                {renderRecentSection()}
              </>
            )}
          </div>

          <div className="pt-4 border-t border-[#D8D8D8] dark:border-[#252525] text-[10px] leading-relaxed text-[#6E6E6E] dark:text-[#787878]">
            {t.onboardingDropHint}
          </div>
        </aside>

        {/* Right Template-First Gallery */}
        <section className="flex-1 min-w-0 overflow-y-auto p-6 lg:p-8">
          <div className="max-w-5xl mx-auto space-y-6">
            {/* Heading & Category Filter Bar */}
            <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#DCDCDC] dark:border-[#242424] pb-4">
              <div>
                <h1 className="text-lg font-semibold tracking-tight text-[#111111] dark:text-[#F2F2F2]">
                  {t.onboardingChooseTemplate}
                </h1>
                <p className="text-xs text-[#606060] dark:text-[#8F8F8F] mt-1">
                  {t.onboardingChooseHint}
                </p>
              </div>

              <div
                role="group"
                aria-label="Template categories"
                className="flex items-center gap-1 p-0.5 rounded bg-[#E4E4E4] dark:bg-[#1B1B1B] border border-[#D4D4D4] dark:border-[#292929]"
              >
                {categories.map((cat) => (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setSelectedCategory(cat.id)}
                    className={`px-2.5 py-1 rounded text-[11px] font-medium transition-colors whitespace-nowrap cursor-pointer ${
                      selectedCategory === cat.id
                        ? 'bg-white dark:bg-[#2C2C2C] text-[#111111] dark:text-[#F2F2F2]'
                        : 'text-[#5A5A5A] dark:text-[#909090] hover:text-[#111111] dark:hover:text-[#E5E5E5]'
                    }`}
                  >
                    {cat.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Clean Dense NLE Template Grid */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {filteredTemplates.map((tpl, idx) => {
                const name = locale === 'id' ? tpl.nameId : tpl.nameEn;
                const desc = locale === 'id' ? tpl.descriptionId : tpl.descriptionEn;
                const totalSec = tpl.slots.reduce((acc, s) => acc + s.duration, 0);
                const isFeatured = selectedCategory === 'all' && idx === 0;

                return (
                  <button
                    key={tpl.id}
                    type="button"
                    onClick={() => onStartFromTemplate(tpl)}
                    className={`group text-left rounded overflow-hidden border bg-white dark:bg-[#191919] transition-colors cursor-pointer flex flex-col ${
                      isFeatured
                        ? 'border-[#C98524]/70 dark:border-[#E59A3C]/65 hover:border-[#B96F12] dark:hover:border-[#E59A3C]'
                        : 'border-[#D4D4D4] dark:border-[#282828] hover:border-[#888888] dark:hover:border-[#E59A3C]/70'
                    }`}
                  >
                    <div className="relative aspect-video bg-[#0E0E0E] overflow-hidden w-full">
                      {tpl.thumbnailUrl ? (
                        <img
                          src={tpl.thumbnailUrl}
                          alt={name}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-200"
                        />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center text-[#555555]">
                          <LayoutTemplate className="w-7 h-7" />
                        </div>
                      )}
                      <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/15 to-transparent" />
                      {isFeatured && (
                        <span className="absolute top-2 left-2.5 px-1.5 py-0.5 rounded-xs text-[9px] font-mono-tabular font-semibold uppercase tracking-wide bg-[#E59A3C] text-[#111111]">
                          {locale === 'id' ? 'Utama' : 'Featured'}
                        </span>
                      )}
                      <div className="absolute bottom-2 left-2.5 right-2.5 flex items-center justify-between text-[10px] font-mono-tabular text-[#E5E5E5]">
                        <span>
                          {tpl.slots.length} slot · {totalSec.toFixed(1)}s
                        </span>
                        <span>
                          {tpl.settings.resolutionId.replace('-', ' ').toUpperCase()} · {tpl.settings.fps}fps
                        </span>
                      </div>
                    </div>

                    <div className="p-3 space-y-1 flex-1">
                      <div className="text-[13px] font-semibold text-[#161616] dark:text-[#EDEDED] group-hover:text-[#B96F12] dark:group-hover:text-[#E59A3C] transition-colors">
                        {name}
                      </div>
                      <p className="text-[11px] leading-snug text-[#666666] dark:text-[#8C8C8C] line-clamp-2">
                        {desc}
                      </p>
                    </div>
                  </button>
                );
              })}

              {/* Balanced 6th Grid Card: Import Custom .rctpl Template */}
              {selectedCategory === 'all' && (
                <button
                  type="button"
                  data-testid="onboarding-import-template-card"
                  onClick={() => tplInputRef.current?.click()}
                  className="group text-left rounded overflow-hidden border border-dashed border-[#C6C6C6] dark:border-[#323232] bg-[#EAEAEA]/60 dark:bg-[#161616]/80 hover:border-[#B96F12] dark:hover:border-[#E59A3C]/75 hover:bg-white dark:hover:bg-[#1A1A1A] transition-colors cursor-pointer flex flex-col justify-between min-h-[210px] p-5"
                >
                  <div className="w-9 h-9 rounded flex items-center justify-center bg-[#DFDFDF] dark:bg-[#222222] text-[#666666] dark:text-[#9A9A9A] group-hover:text-[#B96F12] dark:group-hover:text-[#E59A3C] transition-colors">
                    <Upload className="w-4 h-4" />
                  </div>
                  <div className="space-y-1 mt-6">
                    <div className="text-[13px] font-semibold text-[#1A1A1A] dark:text-[#E6E6E6] group-hover:text-[#B96F12] dark:group-hover:text-[#E59A3C] transition-colors">
                      {t.onboardingImportTemplate}
                    </div>
                    <p className="text-[11px] leading-snug text-[#666666] dark:text-[#8C8C8C]">
                      {locale === 'id'
                        ? 'Muat berkas template .rctpl kustom lengkap dengan slot video, teks, dan preset warna.'
                        : 'Load a custom .rctpl template file complete with video slots, text layers, and color presets.'}
                    </p>
                  </div>
                </button>
              )}
            </div>
          </div>
        </section>
      </main>
    </div>
  );
};
