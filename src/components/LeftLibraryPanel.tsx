import React, { useRef, useState } from 'react';
import {
  ArrowRightLeft,
  Check,
  Download,
  Film,
  FolderOpen,
  Layers,
  LayoutTemplate,
  Link2,
  Music,
  Palette,
  Plus,
  Puzzle,
  RotateCcw,
  Save,
  Search,
  Type,
  Upload,
  X,
} from 'lucide-react';
import type {
  Clip,
  RcPlugin,
  LeftPanelTab,
  Locale,
  MediaAsset,
  ProjectDocument,
  TemplateDocument,
  TextPresetCategory,
  TextPresetDefinition,
  TransitionType,
} from '../types/editor';
import type { Translations } from '../data/i18n';
import { TEXT_PRESETS, TRANSITION_PRESETS } from '../data/presets';
import { BUILTIN_LUTS, generateSampleCubeLutText } from '../engine/lutParser';
import {
  getProjectContentDuration,
  wouldCreateProjectCycle,
} from '../engine/nestedProjectEngine';

interface LeftLibraryPanelProps {
  widthPx: number;
  activeTab: LeftPanelTab;
  onTabChange: (tab: LeftPanelTab) => void;
  locale: Locale;
  t: Translations;
  templates: TemplateDocument[];
  activeTemplateId?: string;
  onOpenTemplateGallery: () => void;
  onSaveAsTemplate: () => void;
  onImportTemplateFile: (file: File) => void;
  media: MediaAsset[];
  onImportLocalMedia: (files: FileList) => void;
  onAddMediaToTimeline: (asset: MediaAsset) => void;
  videoSlotClips: Clip[];
  textSlotClips: Clip[];
  selectedClip: Clip | null;
  onSelectSlotClip: (clipId: string, startTime: number) => void;
  onReplaceClipMedia: (clipId: string, mediaId: string, mediaName: string) => void;
  onReplaceSlotWithLocalFile: (clipId: string, file: File) => void;
  onUpdateTextSlot: (clipId: string, patch: { content?: string; subContent?: string }) => void;
  onAddTextPreset: (preset: TextPresetDefinition) => void;
  onApplyTextPresetToSelected: (preset: TextPresetDefinition) => void;
  onImportSubtitleFile: (file: File) => void;
  onExportSrt: () => void;
  onExportVtt: () => void;
  onApplyTransition: (side: 'in' | 'out', transition: TransitionType) => void;
  colorClips: Clip[];
  onSelectClip: (clipId: string) => void;
  onAddColorLayer: () => void;
  onApplyLutPresetToColorLayer: (lutId: string) => void;
  onImportCubeLut: (file: File) => void;
  plugins: RcPlugin[];
  onTogglePluginEnabled: (pluginId: string) => void;
  onTogglePluginOnSelectedClip: (pluginId: string) => void;
  onImportPluginFile: (file: File) => void;
  onDownloadPlugin: (plugin: RcPlugin) => void;
  onOpenPluginBuilder: () => void;
  // Nested / Linked Projects (Live Link)
  currentProjectId: string;
  savedProjects: ProjectDocument[];
  linkedProjectsMap: ReadonlyMap<string, ProjectDocument>;
  onSaveCurrentProjectToLibrary: () => void;
  onAddNestedProjectToTimeline: (projectId: string) => void;
  onImportRcprojAsNested: (file: File) => void;
}

type MediaSubTab = 'assets' | 'linked';
type MediaKindFilter = 'all' | 'visual' | 'audio';

export const LeftLibraryPanel: React.FC<LeftLibraryPanelProps> = ({
  widthPx,
  activeTab,
  onTabChange,
  locale,
  t,
  templates,
  activeTemplateId,
  onOpenTemplateGallery,
  onSaveAsTemplate,
  onImportTemplateFile,
  media,
  onImportLocalMedia,
  onAddMediaToTimeline,
  videoSlotClips,
  textSlotClips,
  selectedClip,
  onSelectSlotClip,
  onReplaceClipMedia,
  onReplaceSlotWithLocalFile,
  onUpdateTextSlot,
  onAddTextPreset,
  onApplyTextPresetToSelected,
  onImportSubtitleFile,
  onExportSrt,
  onExportVtt,
  onApplyTransition,
  colorClips,
  onSelectClip,
  onAddColorLayer,
  onApplyLutPresetToColorLayer,
  onImportCubeLut,
  plugins,
  onTogglePluginEnabled,
  onTogglePluginOnSelectedClip,
  onImportPluginFile,
  onDownloadPlugin,
  onOpenPluginBuilder,
  currentProjectId,
  savedProjects,
  linkedProjectsMap,
  onSaveCurrentProjectToLibrary,
  onAddNestedProjectToTimeline,
  onImportRcprojAsNested,
}) => {
  const [slotSubTab, setSlotSubTab] = useState<'video' | 'text'>('video');
  const [textCategory, setTextCategory] = useState<TextPresetCategory>('subtitle');
  const [mediaSubTab, setMediaSubTab] = useState<MediaSubTab>('assets');
  const [mediaFilter, setMediaFilter] = useState<MediaKindFilter>('all');
  const [mediaSearchQuery, setMediaSearchQuery] = useState('');
  const mediaInputRef = useRef<HTMLInputElement>(null);
  const templateInputRef = useRef<HTMLInputElement>(null);
  const nestedProjectInputRef = useRef<HTMLInputElement>(null);
  const lutInputRef = useRef<HTMLInputElement>(null);
  const pluginInputRef = useRef<HTMLInputElement>(null);
  const slotFileInputRef = useRef<HTMLInputElement>(null);
  const subtitleInputRef = useRef<HTMLInputElement>(null);
  const [pendingSlotClipId, setPendingSlotClipId] = useState<string | null>(null);

  const navItems: Array<{ id: LeftPanelTab; label: string; icon: React.ReactNode }> = [
    { id: 'templates', label: t.tabTemplates, icon: <LayoutTemplate className="w-3.5 h-3.5" /> },
    { id: 'media', label: t.tabMedia, icon: <Film className="w-3.5 h-3.5" /> },
    { id: 'text', label: t.tabText, icon: <Type className="w-3.5 h-3.5" /> },
    { id: 'transitions', label: t.tabTransitions, icon: <ArrowRightLeft className="w-3.5 h-3.5" /> },
    { id: 'color', label: t.tabColor, icon: <Palette className="w-3.5 h-3.5" /> },
    { id: 'plugins', label: t.tabPlugins, icon: <Puzzle className="w-3.5 h-3.5" /> },
  ];

  const triggerSlotLocalUpload = (clipId: string) => {
    setPendingSlotClipId(clipId);
    slotFileInputRef.current?.click();
  };

  const handleDownloadSampleCube = () => {
    const content = generateSampleCubeLutText('RustCut Sunset 3D');
    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'RustCut_Sunset_3D.cube';
    a.click();
    URL.revokeObjectURL(url);
  };

  const filteredTextPresets = TEXT_PRESETS.filter((p) => p.category === textCategory);
  const transitionPlugins = plugins.filter((p) => p.enabled && p.category === 'transition');
  const activeColorClip =
    selectedClip?.type === 'color' ? selectedClip : colorClips[0] ?? null;
  const isColorLayerSelected = Boolean(activeColorClip && selectedClip?.id === activeColorClip.id);
  const videoMediaAssets = media.filter((m) => m.kind !== 'audio');
  const normalizedMediaSearch = mediaSearchQuery.trim().toLowerCase();
  const filteredMediaAssets = media.filter((m) => {
    if (mediaFilter === 'visual' && m.kind === 'audio') return false;
    if (mediaFilter === 'audio' && m.kind !== 'audio') return false;
    if (normalizedMediaSearch) {
      const hay = `${m.name} ${m.codec ?? ''}`.toLowerCase();
      if (!hay.includes(normalizedMediaSearch)) return false;
    }
    return true;
  });
  const linkableProjects = savedProjects.filter(
    (p) => !wouldCreateProjectCycle(currentProjectId, p.id, linkedProjectsMap)
  );
  const isAudioClipSelected = selectedClip?.type === 'audio';
  const canApplyVisualAction = Boolean(selectedClip && selectedClip.type !== 'audio');

  return (
    <aside
      aria-label="Library Panel"
      style={{ width: `${widthPx}px` }}
      className="shrink-0 flex bg-[#F4F4F4] dark:bg-[#181818] overflow-hidden select-none"
    >
      {/* Hidden native file pickers */}
      <input
        ref={mediaInputRef}
        type="file"
        accept="video/*,image/*,audio/*"
        multiple
        className="hidden"
        onChange={(e) => {
          if (e.target.files && e.target.files.length > 0) {
            onImportLocalMedia(e.target.files);
            e.target.value = '';
          }
        }}
      />
      <input
        ref={templateInputRef}
        type="file"
        accept=".rctpl,.kctpl,.json"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) onImportTemplateFile(f);
          e.target.value = '';
        }}
      />
      <input
        ref={nestedProjectInputRef}
        data-testid="input-import-nested-rcproj"
        type="file"
        accept=".rcproj,application/json"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) onImportRcprojAsNested(f);
          e.target.value = '';
        }}
      />
      <input
        ref={lutInputRef}
        type="file"
        accept=".cube"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) onImportCubeLut(f);
          e.target.value = '';
        }}
      />
      <input
        ref={subtitleInputRef}
        data-testid="input-import-subtitle"
        type="file"
        accept=".srt,.vtt,text/vtt,application/x-subrip"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) onImportSubtitleFile(f);
          e.target.value = '';
        }}
      />
      <input
        ref={pluginInputRef}
        type="file"
        accept=".rcplug,.kcplug,.json"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) onImportPluginFile(f);
          e.target.value = '';
        }}
      />
      <input
        ref={slotFileInputRef}
        type="file"
        accept="video/*,image/*"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f && pendingSlotClipId) {
            onReplaceSlotWithLocalFile(pendingSlotClipId, f);
          }
          setPendingSlotClipId(null);
          e.target.value = '';
        }}
      />

      {/* Compact Desktop Tool Rail */}
      <div
        role="tablist"
        aria-orientation="vertical"
        className="w-[68px] shrink-0 flex flex-col items-center py-2 px-1 gap-1 border-r border-[#DADADA] dark:border-[#242424] bg-[#EAEAEA] dark:bg-[#141414]"
      >
        {navItems.map((item) => {
          const isActive = activeTab === item.id;
          return (
            <button
              key={item.id}
              role="tab"
              aria-selected={isActive}
              type="button"
              onClick={() => onTabChange(item.id)}
              className={`w-full py-2 px-0.5 rounded flex flex-col items-center justify-center gap-1 text-[10px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                isActive
                  ? 'bg-white dark:bg-[#262626] text-[#111111] dark:text-[#E59A3C]'
                  : 'text-[#626262] dark:text-[#8E8E8E] hover:text-[#111111] dark:hover:text-[#DDDDDD]'
              }`}
            >
              {item.icon}
              <span className="leading-none">{item.label}</span>
            </button>
          );
        })}
      </div>

      {/* Dense Tool Pane */}
      <div className="flex-1 min-w-0 overflow-y-auto p-3 space-y-3">
        {/* 1. ACTIVE TEMPLATE & VIDEO SLOTS (Dedicated Non-Destructive Slot Workspace) */}
        {activeTab === 'templates' && (() => {
          const activeTemplate = activeTemplateId
            ? templates.find((tpl) => tpl.id === activeTemplateId) ?? null
            : null;
          const activeTemplateName = activeTemplate
            ? locale === 'id'
              ? activeTemplate.nameId
              : activeTemplate.nameEn
            : null;
          const totalSlotDur = videoSlotClips.reduce((acc, c) => acc + c.duration, 0);
          const hasSlots = videoSlotClips.length > 0;

          return (
            <div className="space-y-3" data-testid="template-slots-pane">
              {/* Pane Header */}
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-[11px] font-semibold text-[#1A1A1A] dark:text-[#DEDEDE]">
                  {t.templatesHeading}
                </h2>
              </div>

              {hasSlots ? (
                <>
                  {/* Compact Active Template Summary Card */}
                  <div
                    data-testid="active-template-summary"
                    className="rounded border border-[#D4D4D4] dark:border-[#2A2A2A] bg-white dark:bg-[#1B1B1B] p-2.5 space-y-2"
                  >
                    <div className="flex items-center gap-2.5">
                      {activeTemplate?.thumbnailUrl ? (
                        <div className="w-12 h-8 rounded-xs overflow-hidden bg-black shrink-0 border border-[#D8D8D8] dark:border-[#2C2C2C]">
                          <img
                            src={activeTemplate.thumbnailUrl}
                            alt={activeTemplateName ?? ''}
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover"
                          />
                        </div>
                      ) : (
                        <div className="w-12 h-8 rounded-xs bg-[#EAEAEA] dark:bg-[#222222] flex items-center justify-center text-[#777777] shrink-0">
                          <LayoutTemplate className="w-4 h-4" />
                        </div>
                      )}
                      <div className="min-w-0 flex-1">
                        <div className="text-xs font-semibold text-[#141414] dark:text-[#EFEFEF] truncate">
                          {activeTemplateName ?? t.templatesHeading}
                        </div>
                        <div className="text-[10px] font-mono-tabular text-[#666666] dark:text-[#8C8C8C] mt-0.5 truncate">
                          {videoSlotClips.length} slot · {totalSlotDur.toFixed(1)}s
                          {activeTemplate
                            ? ` · ${activeTemplate.settings.resolutionId.replace('-', ' ').toUpperCase()}`
                            : ''}
                        </div>
                      </div>
                    </div>

                    <button
                      type="button"
                      data-testid="btn-open-template-gallery"
                      onClick={onOpenTemplateGallery}
                      className="w-full flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-xs text-[11px] font-medium border border-[#CCCCCC] dark:border-[#323232] bg-[#F4F4F4] dark:bg-[#222222] text-[#222222] dark:text-[#DFDFDF] hover:border-[#B96F12] dark:hover:border-[#E59A3C] transition-colors cursor-pointer"
                    >
                      <LayoutTemplate className="w-3.5 h-3.5 text-[#B96F12] dark:text-[#E59A3C] shrink-0" />
                      <span>{t.changeTemplateBtn}</span>
                    </button>
                  </div>

                  {/* Sub-tab Switch: Video Slots | Text Slots */}
                  <div
                    role="tablist"
                    aria-label={t.templatesHeading}
                    className="grid grid-cols-2 gap-1 p-0.5 rounded bg-[#E4E4E4] dark:bg-[#131313] border border-[#D4D4D4] dark:border-[#262626]"
                  >
                    <button
                      type="button"
                      role="tab"
                      data-testid="slot-subtab-video"
                      aria-selected={slotSubTab === 'video'}
                      onClick={() => setSlotSubTab('video')}
                      className={`py-1 px-1.5 rounded-xs text-[10px] font-semibold transition-colors whitespace-nowrap truncate cursor-pointer ${
                        slotSubTab === 'video'
                          ? 'bg-white dark:bg-[#282828] text-[#111111] dark:text-[#E59A3C]'
                          : 'text-[#606060] dark:text-[#8E8E8E] hover:text-[#111111] dark:hover:text-[#DCDCDC]'
                      }`}
                    >
                      {t.slotSubtabVideo} ({videoSlotClips.length})
                    </button>
                    <button
                      type="button"
                      role="tab"
                      data-testid="slot-subtab-text"
                      aria-selected={slotSubTab === 'text'}
                      onClick={() => setSlotSubTab('text')}
                      className={`py-1 px-1.5 rounded-xs text-[10px] font-semibold transition-colors whitespace-nowrap truncate cursor-pointer ${
                        slotSubTab === 'text'
                          ? 'bg-white dark:bg-[#282828] text-[#111111] dark:text-[#E59A3C]'
                          : 'text-[#606060] dark:text-[#8E8E8E] hover:text-[#111111] dark:hover:text-[#DCDCDC]'
                      }`}
                    >
                      {t.slotSubtabText} ({textSlotClips.length})
                    </button>
                  </div>

                  {slotSubTab === 'video' ? (
                    /* Dedicated Active Video Slots List */
                    <div className="space-y-2 pt-0.5" data-testid="slot-video-list">
                      <div className="flex items-center justify-between text-[10px] font-semibold text-[#666666] dark:text-[#8A8A8A]">
                        <span>{t.activeTemplateSlots}</span>
                        <span className="font-mono-tabular text-[#555555] dark:text-[#9A9A9A]">
                          {videoSlotClips.length}
                        </span>
                      </div>

                      <div className="space-y-1.5">
                        {videoSlotClips.map((slotClip) => {
                          const currentMedia = media.find((m) => m.id === slotClip.mediaId);
                          const slotDef = activeTemplate?.slots.find(
                            (s) => s.slotId === slotClip.slotId || s.clipId === slotClip.id
                          );
                          const defaultMediaAsset = slotDef?.defaultMediaId
                            ? media.find((m) => m.id === slotDef.defaultMediaId)
                            : undefined;
                          const isReplaced = Boolean(
                            currentMedia?.isUserUploaded ||
                              (slotDef?.defaultMediaId &&
                                slotClip.mediaId &&
                                slotClip.mediaId !== slotDef.defaultMediaId)
                          );
                          const isSelected = selectedClip?.id === slotClip.id;
                          const slotTitle =
                            locale === 'id'
                              ? slotClip.slotLabelId ?? slotClip.name
                              : slotClip.slotLabelEn ?? slotClip.name;

                          return (
                            <div
                              key={slotClip.id}
                              data-testid={`slot-card-${slotClip.id}`}
                              onClick={() => onSelectSlotClip(slotClip.id, slotClip.startTime)}
                              onDragOver={(e) => e.preventDefault()}
                              onDrop={(e) => {
                                e.preventDefault();
                                const draggedMediaId = e.dataTransfer.getData(
                                  'application/x-rustcut-media'
                                );
                                if (draggedMediaId) {
                                  const found = media.find((m) => m.id === draggedMediaId);
                                  if (found) onReplaceClipMedia(slotClip.id, found.id, found.name);
                                } else if (e.dataTransfer.files?.[0]) {
                                  onReplaceSlotWithLocalFile(slotClip.id, e.dataTransfer.files[0]);
                                }
                              }}
                              className={`rounded p-2 space-y-1.5 border transition-colors cursor-pointer ${
                                isSelected
                                  ? 'bg-white dark:bg-[#22201C] border-[#B96F12]/70 dark:border-[#E59A3C]/70'
                                  : 'bg-[#EAEAEA]/80 dark:bg-[#1C1C1C] border-[#D4D4D4] dark:border-[#2A2A2A] hover:border-[#999999] dark:hover:border-[#3E3E3E]'
                              }`}
                            >
                              <div className="flex items-center gap-2">
                                <div className="relative w-11 h-7 rounded-xs overflow-hidden bg-black shrink-0 border border-black/20">
                                  {currentMedia?.kind === 'image' ? (
                                    <img
                                      src={currentMedia.url}
                                      alt={currentMedia.name}
                                      referrerPolicy="no-referrer"
                                      className="w-full h-full object-cover"
                                    />
                                  ) : currentMedia?.kind === 'video' ? (
                                    <>
                                      {currentMedia.posterUrl ? (
                                        <img
                                          src={currentMedia.posterUrl}
                                          alt={currentMedia.name}
                                          referrerPolicy="no-referrer"
                                          className="w-full h-full object-cover"
                                        />
                                      ) : (
                                        <video
                                          src={`${currentMedia.url}#t=0.4`}
                                          muted
                                          playsInline
                                          preload="metadata"
                                          className="w-full h-full object-cover"
                                        />
                                      )}
                                      <span className="absolute bottom-0 right-0 px-0.5 text-[7px] font-mono-tabular font-semibold bg-black/75 text-white leading-tight">
                                        MP4
                                      </span>
                                    </>
                                  ) : (
                                    <div className="w-full h-full flex items-center justify-center text-[9px] text-[#777777]">
                                      VID
                                    </div>
                                  )}
                                </div>
                                <div className="min-w-0 flex-1">
                                  <div className="text-[11px] font-medium text-[#161616] dark:text-[#EDEDED] truncate">
                                    {slotTitle}
                                  </div>
                                  <div className="text-[10px] font-mono-tabular text-[#666666] dark:text-[#8A8A8A] mt-0.5 flex items-center gap-1.5">
                                    <span>{slotClip.duration.toFixed(1)}s</span>
                                    <span aria-hidden="true">·</span>
                                    <span
                                      className={
                                        isReplaced
                                          ? 'text-[#B96F12] dark:text-[#E59A3C] font-medium'
                                          : ''
                                      }
                                    >
                                      {isReplaced ? t.slotStatusReplaced : t.slotStatusDefault}
                                    </span>
                                  </div>
                                </div>
                              </div>

                              <div
                                className="flex items-center gap-1"
                                onClick={(e) => e.stopPropagation()}
                              >
                                <select
                                  aria-label={`${t.replaceSlotMedia} ${slotTitle}`}
                                  value={slotClip.mediaId ?? ''}
                                  onChange={(e) => {
                                    const chosen = media.find((m) => m.id === e.target.value);
                                    if (chosen) {
                                      onReplaceClipMedia(slotClip.id, chosen.id, chosen.name);
                                    }
                                  }}
                                  className="flex-1 min-w-0 text-[10px] px-1.5 py-1 rounded-xs bg-white dark:bg-[#141414] border border-[#CCCCCC] dark:border-[#323232] text-[#222222] dark:text-[#CCCCCC] outline-none focus:border-[#E59A3C]"
                                >
                                  {videoMediaAssets.map((m) => (
                                    <option key={m.id} value={m.id}>
                                      {m.name}
                                    </option>
                                  ))}
                                </select>
                                {isReplaced && defaultMediaAsset && (
                                  <button
                                    type="button"
                                    data-testid={`slot-reset-${slotClip.id}`}
                                    onClick={() =>
                                      onReplaceClipMedia(
                                        slotClip.id,
                                        defaultMediaAsset.id,
                                        slotTitle
                                      )
                                    }
                                    aria-label={t.slotResetToDefault}
                                    title={t.slotResetToDefault}
                                    className="p-1 rounded-xs bg-white dark:bg-[#141414] border border-[#CCCCCC] dark:border-[#323232] text-[#B96F12] dark:text-[#E59A3C] hover:border-[#B96F12] dark:hover:border-[#E59A3C] shrink-0 cursor-pointer"
                                  >
                                    <RotateCcw className="w-3 h-3" />
                                  </button>
                                )}
                                <button
                                  type="button"
                                  onClick={() => triggerSlotLocalUpload(slotClip.id)}
                                  aria-label={`${t.importLocalMedia} ${slotTitle}`}
                                  title={t.importLocalMedia}
                                  className="p-1 rounded-xs bg-white dark:bg-[#141414] border border-[#CCCCCC] dark:border-[#323232] text-[#555555] dark:text-[#AAAAAA] hover:text-[#111111] dark:hover:text-[#E59A3C] hover:border-[#888888] dark:hover:border-[#E59A3C] shrink-0 cursor-pointer"
                                >
                                  <Upload className="w-3 h-3" />
                                </button>
                              </div>
                            </div>
                          );
                        })}
                      </div>

                      <p className="text-[10px] leading-snug text-[#707070] dark:text-[#7E7E7E] pt-0.5">
                        {t.slotDropHint}
                      </p>
                    </div>
                  ) : (
                    /* Dedicated Quick Text Slots List (Inline Copy Editor) */
                    <div className="space-y-2 pt-0.5" data-testid="slot-text-list">
                      <div className="flex items-center justify-between text-[10px] font-semibold text-[#666666] dark:text-[#8A8A8A]">
                        <span>{t.activeTextSlots}</span>
                        <span className="font-mono-tabular text-[#555555] dark:text-[#9A9A9A]">
                          {textSlotClips.length}
                        </span>
                      </div>

                      {textSlotClips.length === 0 ? (
                        <p className="text-[11px] leading-relaxed text-[#6E6E6E] dark:text-[#868686] py-3">
                          {t.noTextSlotsHint}
                        </p>
                      ) : (
                        <div className="space-y-1.5">
                          {textSlotClips.map((textClip) => {
                            const isSelected = selectedClip?.id === textClip.id;
                            const endTime = textClip.startTime + textClip.duration;
                            const trackTag = textClip.trackId === 'track-t2' ? 'T2' : 'T1';

                            return (
                              <div
                                key={textClip.id}
                                data-testid={`text-slot-card-${textClip.id}`}
                                onClick={() => onSelectSlotClip(textClip.id, textClip.startTime)}
                                className={`rounded p-2 space-y-1.5 border transition-colors cursor-pointer ${
                                  isSelected
                                    ? 'bg-white dark:bg-[#22201C] border-[#B96F12]/70 dark:border-[#E59A3C]/70'
                                    : 'bg-[#EAEAEA]/80 dark:bg-[#1C1C1C] border-[#D4D4D4] dark:border-[#2A2A2A] hover:border-[#999999] dark:hover:border-[#3E3E3E]'
                                }`}
                              >
                                <div className="flex items-center justify-between gap-2">
                                  <span className="text-[11px] font-medium text-[#161616] dark:text-[#EDEDED] truncate">
                                    {textClip.name}
                                  </span>
                                  <span className="text-[9px] font-mono-tabular text-[#666666] dark:text-[#8A8A8A] shrink-0">
                                    {trackTag} · {textClip.startTime.toFixed(1)}s–{endTime.toFixed(1)}s
                                  </span>
                                </div>

                                <div
                                  className="space-y-1"
                                  onClick={(e) => e.stopPropagation()}
                                >
                                  <input
                                    type="text"
                                    aria-label={`${t.primaryText} · ${textClip.name}`}
                                    data-testid={`text-slot-input-${textClip.id}`}
                                    value={textClip.text?.content ?? ''}
                                    onFocus={() => onSelectSlotClip(textClip.id, textClip.startTime)}
                                    onChange={(e) =>
                                      onUpdateTextSlot(textClip.id, { content: e.target.value })
                                    }
                                    placeholder={t.primaryText}
                                    className="w-full text-[11px] px-2 py-1 rounded-xs bg-white dark:bg-[#141414] border border-[#CCCCCC] dark:border-[#323232] text-[#1A1A1A] dark:text-[#EAEAEA] outline-none focus:border-[#E59A3C]"
                                  />
                                  {textClip.text?.subContent !== undefined && (
                                    <input
                                      type="text"
                                      aria-label={`${t.secondaryText} · ${textClip.name}`}
                                      value={textClip.text.subContent}
                                      onFocus={() => onSelectSlotClip(textClip.id, textClip.startTime)}
                                      onChange={(e) =>
                                        onUpdateTextSlot(textClip.id, { subContent: e.target.value })
                                      }
                                      placeholder={t.secondaryText}
                                      className="w-full text-[10px] px-2 py-1 rounded-xs bg-white dark:bg-[#141414] border border-[#D4D4D4] dark:border-[#2C2C2C] text-[#444444] dark:text-[#BDBDBD] outline-none focus:border-[#E59A3C]"
                                    />
                                  )}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}

                      <p className="text-[10px] leading-snug text-[#707070] dark:text-[#7E7E7E] pt-0.5">
                        {t.textSlotDropHint}
                      </p>
                    </div>
                  )}
                </>
              ) : (
                /* Clean Non-Template / Custom Timeline Empty State */
                <div
                  data-testid="non-template-slots-empty"
                  className="rounded border border-[#D4D4D4] dark:border-[#2A2A2A] bg-white dark:bg-[#1A1A1A] p-3.5 space-y-3"
                >
                  <div className="space-y-1">
                    <div className="flex items-center gap-1.5 text-xs font-semibold text-[#161616] dark:text-[#EDEDED]">
                      <LayoutTemplate className="w-3.5 h-3.5 text-[#B96F12] dark:text-[#E59A3C]" />
                      <span>{t.nonTemplateTitle}</span>
                    </div>
                    <p className="text-[11px] leading-relaxed text-[#626262] dark:text-[#8E8E8E]">
                      {t.nonTemplateHint}
                    </p>
                  </div>

                  <div className="space-y-1.5">
                    <button
                      type="button"
                      data-testid="btn-open-template-gallery"
                      onClick={onOpenTemplateGallery}
                      className="w-full flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-xs text-[11px] font-semibold bg-[#E59A3C] text-[#111111] hover:opacity-90 transition-opacity cursor-pointer"
                    >
                      <LayoutTemplate className="w-3.5 h-3.5 shrink-0" />
                      <span>{t.chooseTemplateBtn}</span>
                    </button>

                    <button
                      type="button"
                      data-testid="btn-save-as-template"
                      onClick={onSaveAsTemplate}
                      className="w-full flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-xs text-[11px] font-medium border border-[#CCCCCC] dark:border-[#323232] bg-[#F4F4F4] dark:bg-[#222222] text-[#222222] dark:text-[#D5D5D5] hover:border-[#888888] dark:hover:border-[#555555] transition-colors cursor-pointer"
                    >
                      <Save className="w-3.5 h-3.5 shrink-0" />
                      <span>{t.saveAsTemplateBtn}</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          );
        })()}

        {/* 2. MEDIA BIN & LINKED PROJECTS (Clean Sub-tab Separation) */}
        {activeTab === 'media' && (
          <div className="space-y-2.5">
            {/* Sub-tab Switch: Media | Linked Projects */}
            <div
              role="tablist"
              aria-label={t.mediaHeading}
              className="grid grid-cols-2 gap-1 p-0.5 rounded bg-[#E4E4E4] dark:bg-[#131313] border border-[#D4D4D4] dark:border-[#262626]"
            >
              <button
                type="button"
                role="tab"
                data-testid="media-subtab-assets"
                aria-selected={mediaSubTab === 'assets'}
                onClick={() => setMediaSubTab('assets')}
                className={`py-1 px-1.5 rounded-xs text-[10px] font-semibold transition-colors whitespace-nowrap truncate cursor-pointer ${
                  mediaSubTab === 'assets'
                    ? 'bg-white dark:bg-[#282828] text-[#111111] dark:text-[#F0F0F0]'
                    : 'text-[#606060] dark:text-[#8E8E8E] hover:text-[#111111] dark:hover:text-[#DCDCDC]'
                }`}
              >
                {t.mediaSubtabAssets} ({media.length})
              </button>
              <button
                type="button"
                role="tab"
                data-testid="media-subtab-linked"
                aria-selected={mediaSubTab === 'linked'}
                onClick={() => setMediaSubTab('linked')}
                className={`py-1 px-1.5 rounded-xs text-[10px] font-semibold transition-colors whitespace-nowrap truncate cursor-pointer ${
                  mediaSubTab === 'linked'
                    ? 'bg-white dark:bg-[#252F45] text-[#1B253A] dark:text-[#DCE6FF]'
                    : 'text-[#606060] dark:text-[#8E8E8E] hover:text-[#111111] dark:hover:text-[#DCDCDC]'
                }`}
              >
                {t.mediaSubtabLinked} ({linkableProjects.length})
              </button>
            </div>

            {mediaSubTab === 'assets' ? (
              <div className="space-y-2.5" data-testid="media-assets-pane">
                {/* Header + Import CTA */}
                <div className="flex items-center justify-between gap-2">
                  {/* Type Filter Segmented Strip */}
                  <div className="flex items-center gap-0.5 p-0.5 rounded-xs bg-[#E4E4E4] dark:bg-[#131313] border border-[#D4D4D4] dark:border-[#262626]">
                    {(
                      [
                        { id: 'all', label: t.mediaFilterAll },
                        { id: 'visual', label: t.mediaFilterVideo },
                        { id: 'audio', label: t.mediaFilterAudio },
                      ] as Array<{ id: MediaKindFilter; label: string }>
                    ).map((f) => (
                      <button
                        key={f.id}
                        type="button"
                        data-testid={`media-filter-${f.id}`}
                        onClick={() => setMediaFilter(f.id)}
                        className={`px-1.5 py-0.5 rounded-xs text-[9px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                          mediaFilter === f.id
                            ? 'bg-white dark:bg-[#282828] text-[#111111] dark:text-[#E59A3C]'
                            : 'text-[#606060] dark:text-[#8A8A8A] hover:text-[#111111] dark:hover:text-[#DCDCDC]'
                        }`}
                      >
                        {f.label}
                      </button>
                    ))}
                  </div>

                  <button
                    type="button"
                    onClick={() => mediaInputRef.current?.click()}
                    className="flex items-center gap-1 px-2 py-1 rounded-xs text-[10px] font-semibold bg-[#222222] text-white dark:bg-[#2C2C2C] dark:text-[#EFEFEF] hover:dark:bg-[#383838] cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <Upload className="w-3 h-3" />
                    <span>{t.importLocalMedia}</span>
                  </button>
                </div>

                {/* Quick Media Search Box */}
                <div className="relative flex items-center">
                  <Search
                    aria-hidden="true"
                    className="w-3 h-3 text-[#777777] dark:text-[#7E7E7E] absolute left-2 pointer-events-none"
                  />
                  <input
                    type="text"
                    data-testid="media-search-input"
                    value={mediaSearchQuery}
                    onChange={(e) => setMediaSearchQuery(e.target.value)}
                    placeholder={t.mediaSearchPlaceholder}
                    aria-label={t.mediaSearchPlaceholder}
                    className="w-full pl-6 pr-6 py-1 rounded-xs text-[11px] bg-white dark:bg-[#131313] border border-[#D4D4D4] dark:border-[#2A2A2A] text-[#1A1A1A] dark:text-[#E6E6E6] placeholder:text-[#888888] dark:placeholder:text-[#666666] outline-none focus:border-[#E59A3C]"
                  />
                  {mediaSearchQuery && (
                    <button
                      type="button"
                      data-testid="media-search-clear"
                      aria-label={t.cancelBtn}
                      onClick={() => setMediaSearchQuery('')}
                      className="absolute right-1.5 p-0.5 text-[#777777] hover:text-[#111111] dark:hover:text-[#EFEFEF] cursor-pointer"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  )}
                </div>

                <div
                  onDragOver={(e) => {
                    if (e.dataTransfer.types.includes('Files')) e.preventDefault();
                  }}
                  onDrop={(e) => {
                    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
                      e.preventDefault();
                      e.stopPropagation();
                      onImportLocalMedia(e.dataTransfer.files);
                    }
                  }}
                  className="min-h-[120px]"
                >
                  {media.length === 0 ? (
                    <p className="text-xs text-[#777777] py-8 text-center">{t.noMediaEmpty}</p>
                  ) : filteredMediaAssets.length === 0 ? (
                    <p className="text-[11px] text-[#777777] py-6 text-center">
                      {normalizedMediaSearch ? t.mediaSearchNoResults : t.noMediaInFilter}
                    </p>
                  ) : (
                    <div className="grid grid-cols-2 gap-2">
                      {filteredMediaAssets.map((asset) => {
                        const isAudio = asset.kind === 'audio';
                        const canAssignToSelected =
                          (isAudio && selectedClip?.type === 'audio') ||
                          (!isAudio && selectedClip?.type === 'video' && !selectedClip.linkedProjectId);
                        const miniPeaks = asset.waveformPeaks?.slice(0, 32);

                        return (
                          <div
                            key={asset.id}
                            data-testid={`media-asset-${asset.id}`}
                            draggable
                            onDragStart={(e) => {
                              e.dataTransfer.setData(
                                isAudio ? 'application/x-rustcut-audio' : 'application/x-rustcut-media',
                                asset.id
                              );
                              e.dataTransfer.effectAllowed = 'copy';
                            }}
                            className="rounded overflow-hidden border border-[#D4D4D4] dark:border-[#2A2A2A] bg-white dark:bg-[#1E1E1E] cursor-grab active:cursor-grabbing"
                          >
                            <div
                              className={`relative aspect-video overflow-hidden ${
                                isAudio ? 'bg-[#122624]' : 'bg-black'
                              }`}
                            >
                              {asset.kind === 'image' ? (
                                <img
                                  src={asset.url}
                                  alt={asset.name}
                                  referrerPolicy="no-referrer"
                                  className="w-full h-full object-cover"
                                />
                              ) : isAudio ? (
                                <div className="w-full h-full flex flex-col justify-between p-1.5">
                                  <div className="flex items-center justify-between">
                                    <Music className="w-3.5 h-3.5 text-[#5AC8BA]" />
                                    <span className="text-[8px] font-mono-tabular text-[#8EDCD2]">
                                      {asset.duration.toFixed(0)}s
                                    </span>
                                  </div>
                                  {miniPeaks && miniPeaks.length > 0 && (
                                    <svg
                                      aria-hidden="true"
                                      className="w-full h-7"
                                      viewBox={`0 0 ${miniPeaks.length} 24`}
                                      preserveAspectRatio="none"
                                    >
                                      {miniPeaks.map((p, idx) => {
                                        const h = Math.max(2, p * 20);
                                        return (
                                          <rect
                                            key={idx}
                                            x={idx + 0.18}
                                            y={22 - h}
                                            width={0.62}
                                            height={h}
                                            fill="#4BB8AA"
                                            opacity={0.85}
                                          />
                                        );
                                      })}
                                    </svg>
                                  )}
                                </div>
                              ) : (
                                <video
                                  src={asset.url}
                                  poster={asset.posterUrl}
                                  muted
                                  playsInline
                                  loop
                                  preload="metadata"
                                  onMouseEnter={(e) => {
                                    void e.currentTarget.play().catch(() => {});
                                  }}
                                  onMouseLeave={(e) => {
                                    e.currentTarget.pause();
                                    try {
                                      e.currentTarget.currentTime = 0;
                                    } catch {
                                      // ignore
                                    }
                                  }}
                                  className="w-full h-full object-cover"
                                />
                              )}
                              <span
                                className={`absolute bottom-1 right-1 text-[9px] font-mono-tabular px-1 rounded-xs ${
                                  isAudio
                                    ? 'text-[#D6FAF5] bg-[#1E5C56]/85'
                                    : 'text-white/90 bg-black/65'
                                }`}
                              >
                                {isAudio ? t.audioBadge : asset.width >= 3840 ? '4K' : 'HD'}
                              </span>
                            </div>
                            <div className="p-1.5 space-y-1">
                              <div
                                title={asset.name}
                                className="text-[10px] font-medium text-[#1E1E1E] dark:text-[#DCDCDC] truncate"
                              >
                                {asset.name}
                              </div>
                              <div className="flex items-center gap-1 min-w-0">
                                {canAssignToSelected && selectedClip ? (
                                  <>
                                    <button
                                      type="button"
                                      data-testid={`media-add-${asset.id}`}
                                      aria-label={`${t.addToTimeline} ${asset.name}`}
                                      title={t.addToTimeline}
                                      onClick={() => onAddMediaToTimeline(asset)}
                                      className="px-1.5 py-0.5 rounded-xs text-[10px] font-semibold bg-[#E6E6E6] dark:bg-[#2A2A2A] text-[#222222] dark:text-[#DCDCDC] hover:bg-[#D5D5D5] dark:hover:bg-[#363636] shrink-0 cursor-pointer flex items-center justify-center"
                                    >
                                      <Plus className="w-3 h-3" />
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => onReplaceClipMedia(selectedClip.id, asset.id, asset.name)}
                                      className="flex-1 min-w-0 py-0.5 px-1 rounded-xs text-[9px] font-semibold text-[#B96F12] dark:text-[#E59A3C] border border-[#E59A3C]/45 hover:bg-[#E59A3C]/15 whitespace-nowrap cursor-pointer text-center"
                                    >
                                      {t.assignToSelected}
                                    </button>
                                  </>
                                ) : (
                                  <button
                                    type="button"
                                    data-testid={`media-add-${asset.id}`}
                                    onClick={() => onAddMediaToTimeline(asset)}
                                    className="w-full py-0.5 px-1 rounded-xs text-[9px] font-medium bg-[#E6E6E6] dark:bg-[#2A2A2A] text-[#222222] dark:text-[#DCDCDC] hover:bg-[#D5D5D5] dark:hover:bg-[#363636] whitespace-nowrap cursor-pointer"
                                  >
                                    {t.addToTimeline}
                                  </button>
                                )}
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>

                <p className="text-[10px] text-[#707070] dark:text-[#7E7E7E]">
                  {t.dragToTimelineHint}
                </p>
              </div>
            ) : (
              /* Dedicated Linked / Nested Projects Sub-Pane */
              <div
                data-testid="nested-projects-section"
                className="rounded border border-[#C6CEDF] dark:border-[#303B54] bg-[#ECEFF6] dark:bg-[#181D29] p-2.5 space-y-2.5"
              >
                <div className="flex items-center gap-1.5 min-w-0">
                  <Link2 className="w-3.5 h-3.5 text-[#3B5998] dark:text-[#7DA2F0] shrink-0" />
                  <h2 className="text-[11px] font-semibold text-[#1B253A] dark:text-[#DCE6FF] truncate">
                    {t.nestedSectionTitle}
                  </h2>
                </div>

                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    data-testid="btn-save-to-library"
                    title={t.nestedSaveCurrentBtn}
                    onClick={onSaveCurrentProjectToLibrary}
                    className="flex items-center justify-center gap-1 px-1.5 py-1.5 rounded-xs text-[10px] font-semibold bg-[#222222] text-white dark:bg-[#28334D] dark:text-[#DCE6FF] hover:opacity-90 cursor-pointer whitespace-nowrap"
                  >
                    <Save className="w-3 h-3 shrink-0" />
                    <span>{locale === 'id' ? 'Simpan' : 'Save'}</span>
                  </button>
                  <button
                    type="button"
                    data-testid="btn-import-nested-rcproj"
                    title={t.nestedImportRcprojBtn}
                    onClick={() => nestedProjectInputRef.current?.click()}
                    className="flex items-center justify-center gap-1 px-1.5 py-1.5 rounded-xs text-[10px] font-semibold border border-[#B8C4DD] dark:border-[#394869] bg-white dark:bg-[#141822] text-[#1E2B44] dark:text-[#B8CBEF] hover:border-[#E59A3C] cursor-pointer whitespace-nowrap"
                  >
                    <FolderOpen className="w-3 h-3 shrink-0" />
                    <span>.rcproj</span>
                  </button>
                </div>

                {linkableProjects.length === 0 ? (
                  <p className="text-[10px] text-[#5B6780] dark:text-[#8696B8] leading-snug py-2">
                    {t.nestedEmptyLibrary}
                  </p>
                ) : (
                  <div className="space-y-1.5">
                    {linkableProjects.map((proj) => {
                      const projDur = getProjectContentDuration(proj.clips);
                      return (
                        <div
                          key={proj.id}
                          data-testid={`nested-library-item-${proj.id}`}
                          draggable
                          onDragStart={(e) => {
                            e.dataTransfer.setData(
                              'application/x-rustcut-nested-project',
                              proj.id
                            );
                            e.dataTransfer.effectAllowed = 'copy';
                          }}
                          className="rounded-xs border border-[#C6CEDF] dark:border-[#2E3A54] bg-white dark:bg-[#131722] px-2 py-2 space-y-1.5 cursor-grab active:cursor-grabbing"
                        >
                          <div className="flex items-center justify-between gap-1.5">
                            <div className="flex items-center gap-1.5 min-w-0">
                              <Layers className="w-3 h-3 text-[#4B6AA8] dark:text-[#7DA2F0] shrink-0" />
                              <span className="text-[11px] font-semibold text-[#182032] dark:text-[#E2EAFF] truncate">
                                {proj.name}
                              </span>
                            </div>
                            <span className="text-[9px] font-mono-tabular text-[#5A6885] dark:text-[#8FA3CC] shrink-0">
                              {projDur.toFixed(1)}s
                            </span>
                          </div>
                          <div className="flex items-center justify-between gap-1">
                            <span className="text-[9px] text-[#6A7690] dark:text-[#7D8FB3] font-mono-tabular">
                              {proj.clips.length} {t.nestedClipsCountLabel}
                            </span>
                            <button
                              type="button"
                              data-testid={`nested-add-${proj.id}`}
                              onClick={() => onAddNestedProjectToTimeline(proj.id)}
                              className="flex items-center gap-0.5 px-2 py-0.5 rounded-xs text-[10px] font-semibold bg-[#E59A3C] text-[#111111] hover:opacity-90 cursor-pointer whitespace-nowrap"
                            >
                              <span>{t.addToTimeline}</span>
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {/* 3. TEXT PRESETS */}
        {activeTab === 'text' && (
          <div className="space-y-2.5">
            <h2 className="text-[11px] font-semibold text-[#1A1A1A] dark:text-[#DEDEDE]">
              {t.textHeading}
            </h2>

            <div className="grid grid-cols-2 gap-1 p-0.5 rounded bg-[#E4E4E4] dark:bg-[#131313] border border-[#D4D4D4] dark:border-[#262626]">
              {(
                [
                  { id: 'subtitle', label: t.textSubtitleCat },
                  { id: 'title', label: t.textTitleCat },
                  { id: 'lower-third', label: t.textLowerThirdCat },
                  { id: 'promo', label: t.textPromoCat },
                ] as Array<{ id: TextPresetCategory; label: string }>
              ).map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setTextCategory(cat.id)}
                  className={`py-1 px-1.5 rounded-xs text-[10px] font-medium transition-colors whitespace-nowrap cursor-pointer ${
                    textCategory === cat.id
                      ? 'bg-white dark:bg-[#282828] text-[#111111] dark:text-[#F0F0F0]'
                      : 'text-[#606060] dark:text-[#8E8E8E] hover:text-[#111111] dark:hover:text-[#DCDCDC]'
                  }`}
                >
                  {cat.label}
                </button>
              ))}
            </div>

            {/* Subtitle .srt / .vtt Import & Export Strip (Contextual: only in Subtitle category) */}
            {textCategory === 'subtitle' && (
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  data-testid="btn-import-subtitle"
                  onClick={() => subtitleInputRef.current?.click()}
                  className="flex-1 inline-flex items-center justify-center gap-1 px-2 py-1 rounded-xs text-[10px] font-semibold bg-[#222222] text-white dark:bg-[#2A2A2A] dark:text-[#E59A3C] hover:opacity-90 whitespace-nowrap cursor-pointer"
                >
                  <Upload className="w-3 h-3 shrink-0" />
                  <span>{t.importSubtitleBtn}</span>
                </button>
                <button
                  type="button"
                  data-testid="btn-export-srt"
                  onClick={onExportSrt}
                  title={t.exportSrtBtn}
                  className="inline-flex items-center gap-0.5 px-1.5 py-1 rounded-xs text-[10px] font-mono-tabular font-medium border border-[#CCCCCC] dark:border-[#2E2E2E] bg-white dark:bg-[#141414] text-[#333333] dark:text-[#CCCCCC] hover:border-[#E59A3C] hover:text-[#111111] dark:hover:text-[#F0F0F0] whitespace-nowrap cursor-pointer"
                >
                  <Download className="w-2.5 h-2.5" />
                  <span>.srt</span>
                </button>
                <button
                  type="button"
                  data-testid="btn-export-vtt"
                  onClick={onExportVtt}
                  title={t.exportVttBtn}
                  className="inline-flex items-center gap-0.5 px-1.5 py-1 rounded-xs text-[10px] font-mono-tabular font-medium border border-[#CCCCCC] dark:border-[#2E2E2E] bg-white dark:bg-[#141414] text-[#333333] dark:text-[#CCCCCC] hover:border-[#E59A3C] hover:text-[#111111] dark:hover:text-[#F0F0F0] whitespace-nowrap cursor-pointer"
                >
                  <Download className="w-2.5 h-2.5" />
                  <span>.vtt</span>
                </button>
              </div>
            )}

            <div className="space-y-2">
              {filteredTextPresets.map((preset) => {
                const label = locale === 'id' ? preset.nameId : preset.nameEn;
                const isTextClipSelected = selectedClip?.type === 'text';
                return (
                  <div
                    key={preset.id}
                    draggable
                    onDragStart={(e) => {
                      e.dataTransfer.setData('application/x-rustcut-text-preset', preset.id);
                      e.dataTransfer.effectAllowed = 'copy';
                    }}
                    className="rounded border border-[#D4D4D4] dark:border-[#2A2A2A] bg-white dark:bg-[#1D1D1D] overflow-hidden cursor-grab active:cursor-grabbing"
                  >
                    <div className="h-12 bg-[#101010] flex flex-col items-center justify-center px-2.5 text-center overflow-hidden">
                      <span
                        className="text-[11px] font-bold truncate max-w-full px-1.5 py-0.5 rounded-xs"
                        style={{
                          color: preset.config.color,
                          backgroundColor:
                            preset.config.bgOpacity > 0 ? preset.config.bgColor : 'transparent',
                        }}
                      >
                        {preset.config.content}
                      </span>
                      {preset.config.subContent && (
                        <span
                          className="text-[9px] mt-0.5 truncate max-w-full"
                          style={{ color: preset.config.accentColor }}
                        >
                          {preset.config.subContent}
                        </span>
                      )}
                    </div>
                    <div className="px-2 py-1.5 space-y-1.5">
                      <div className="flex items-center justify-between gap-1.5">
                        <span
                          title={label}
                          className="text-[11px] font-medium text-[#222222] dark:text-[#DDDDDD] truncate"
                        >
                          {label}
                        </span>
                        {!isTextClipSelected && (
                          <button
                            type="button"
                            onClick={() => onAddTextPreset(preset)}
                            className="px-2 py-0.5 rounded-xs text-[10px] font-semibold bg-[#E5E5E5] dark:bg-[#2C2C2C] text-[#1A1A1A] dark:text-[#EAEAEA] hover:bg-[#D4D4D4] dark:hover:bg-[#3A3A3A] whitespace-nowrap shrink-0 cursor-pointer"
                          >
                            {t.addTextAtPlayhead}
                          </button>
                        )}
                      </div>
                      {isTextClipSelected && (
                        <div className="grid grid-cols-2 gap-1">
                          <button
                            type="button"
                            onClick={() => onAddTextPreset(preset)}
                            className="py-1 px-1.5 rounded-xs text-[10px] font-semibold bg-[#E5E5E5] dark:bg-[#2C2C2C] text-[#1A1A1A] dark:text-[#EAEAEA] hover:bg-[#D4D4D4] dark:hover:bg-[#3A3A3A] whitespace-nowrap cursor-pointer"
                          >
                            {t.addTextAtPlayhead}
                          </button>
                          <button
                            type="button"
                            onClick={() => onApplyTextPresetToSelected(preset)}
                            className="py-1 px-1.5 rounded-xs text-[10px] font-semibold text-[#B96F12] dark:text-[#E59A3C] border border-[#E59A3C]/45 hover:bg-[#E59A3C]/15 whitespace-nowrap cursor-pointer"
                          >
                            {t.applyStyleToSelected}
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* 4. TRANSITIONS */}
        {activeTab === 'transitions' && (
          <div className="space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-[11px] font-semibold text-[#1A1A1A] dark:text-[#DEDEDE]">
                {t.transitionsHeading}
              </h2>
              <span className="text-[10px] text-[#707070] dark:text-[#848484] truncate max-w-[125px]">
                {canApplyVisualAction && selectedClip
                  ? selectedClip.name
                  : t.noClipSelectedForTransition}
              </span>
            </div>

            {isAudioClipSelected && (
              <p
                data-testid="transitions-audio-guard"
                className="text-[10px] leading-snug px-2 py-1.5 rounded-xs bg-[#EAEAEA] dark:bg-[#1E1E1E] border border-[#D4D4D4] dark:border-[#2C2C2C] text-[#606060] dark:text-[#969696]"
              >
                {t.visualOnlyTransitionHint}
              </p>
            )}

            <div className="space-y-1">
              {TRANSITION_PRESETS.map((tr) => {
                const trName = locale === 'id' ? tr.nameId : tr.nameEn;
                return (
                  <div
                    key={tr.id}
                    draggable
                    onDragStart={(e) => {
                      e.dataTransfer.setData('application/x-rustcut-transition', tr.id);
                      e.dataTransfer.effectAllowed = 'copy';
                    }}
                    className="px-2 py-1.5 rounded bg-[#EAEAEA] dark:bg-[#202020] border border-[#D8D8D8] dark:border-[#2B2B2B] flex items-center justify-between gap-1.5 cursor-grab active:cursor-grabbing"
                  >
                    <span
                      title={trName}
                      className="text-[11px] font-medium text-[#1E1E1E] dark:text-[#E0E0E0] truncate min-w-0"
                    >
                      {trName}
                    </span>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        disabled={!canApplyVisualAction}
                        onClick={() => onApplyTransition('in', tr.id)}
                        className={`px-1.5 py-0.5 rounded-xs text-[10px] font-medium transition-colors whitespace-nowrap cursor-pointer disabled:cursor-not-allowed ${
                          canApplyVisualAction && selectedClip?.transitionIn === tr.id
                            ? 'bg-[#222222] text-white dark:bg-[#E59A3C] dark:text-[#111111]'
                            : 'bg-white dark:bg-[#161616] border border-[#CCCCCC] dark:border-[#323232] text-[#444444] dark:text-[#BBBBBB] disabled:opacity-35'
                        }`}
                      >
                        {t.applyAsIn}
                      </button>
                      <button
                        type="button"
                        disabled={!canApplyVisualAction}
                        onClick={() => onApplyTransition('out', tr.id)}
                        className={`px-1.5 py-0.5 rounded-xs text-[10px] font-medium transition-colors whitespace-nowrap cursor-pointer disabled:cursor-not-allowed ${
                          canApplyVisualAction && selectedClip?.transitionOut === tr.id
                            ? 'bg-[#222222] text-white dark:bg-[#E59A3C] dark:text-[#111111]'
                            : 'bg-white dark:bg-[#161616] border border-[#CCCCCC] dark:border-[#323232] text-[#444444] dark:text-[#BBBBBB] disabled:opacity-35'
                        }`}
                      >
                        {t.applyAsOut}
                      </button>
                    </div>
                  </div>
                );
              })}

              {transitionPlugins.length > 0 && (
                <div className="pt-2 space-y-1">
                  <div className="text-[10px] font-semibold text-[#777777] dark:text-[#8A8A8A]">
                    {t.pluginTransitionsLabel}
                  </div>
                  {transitionPlugins.map((plug) => {
                    const pid: TransitionType = `plugin:${plug.id}`;
                    return (
                      <div
                        key={plug.id}
                        draggable
                        onDragStart={(e) => {
                          e.dataTransfer.setData('application/x-rustcut-transition', pid);
                          e.dataTransfer.effectAllowed = 'copy';
                        }}
                        className="px-2 py-1.5 rounded bg-[#E59A3C]/10 border border-[#E59A3C]/35 flex items-center justify-between gap-1.5 cursor-grab active:cursor-grabbing"
                      >
                        <span
                          title={plug.name}
                          className="text-[11px] font-medium text-[#1E1E1E] dark:text-[#F0D5B0] truncate min-w-0"
                        >
                          {plug.name}
                        </span>
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            disabled={!canApplyVisualAction}
                            onClick={() => onApplyTransition('in', pid)}
                            className={`px-1.5 py-0.5 rounded-xs text-[10px] font-medium cursor-pointer disabled:cursor-not-allowed ${
                              canApplyVisualAction && selectedClip?.transitionIn === pid
                                ? 'bg-[#E59A3C] text-[#111111]'
                                : 'bg-white dark:bg-[#161616] text-[#444444] dark:text-[#CCCCCC] disabled:opacity-35'
                            }`}
                          >
                            {t.applyAsIn}
                          </button>
                          <button
                            type="button"
                            disabled={!canApplyVisualAction}
                            onClick={() => onApplyTransition('out', pid)}
                            className={`px-1.5 py-0.5 rounded-xs text-[10px] font-medium cursor-pointer disabled:cursor-not-allowed ${
                              canApplyVisualAction && selectedClip?.transitionOut === pid
                                ? 'bg-[#E59A3C] text-[#111111]'
                                : 'bg-white dark:bg-[#161616] text-[#444444] dark:text-[#CCCCCC] disabled:opacity-35'
                            }`}
                          >
                            {t.applyAsOut}
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        )}

        {/* 5. COLOR & LUT LAYER */}
        {activeTab === 'color' && (
          <div className="space-y-2.5">
            <div className="flex items-center justify-between gap-1.5">
              <h2 className="text-[11px] font-semibold text-[#1A1A1A] dark:text-[#DEDEDE]">
                {t.colorHeading}
              </h2>
              <button
                type="button"
                onClick={onAddColorLayer}
                className="px-2 py-0.5 rounded text-[10px] font-semibold bg-[#222222] text-white dark:bg-[#2C2C2C] dark:text-[#E59A3C] cursor-pointer whitespace-nowrap"
              >
                {t.addColorLayer}
              </button>
            </div>

            {activeColorClip && (
              isColorLayerSelected ? (
                <div
                  data-testid="color-layer-active-status"
                  className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-xs border border-[#E59A3C]/40 bg-[#E59A3C]/10 text-[10px] font-medium text-[#9C5C0E] dark:text-[#E59A3C]"
                >
                  <Check className="w-3 h-3 shrink-0" />
                  <span className="truncate">{t.colorLayerActiveHint}</span>
                </div>
              ) : (
                <button
                  type="button"
                  data-testid="btn-select-color-layer"
                  onClick={() => onSelectClip(activeColorClip.id)}
                  className="w-full py-1.5 px-2 rounded-xs text-[11px] font-semibold bg-[#E59A3C] text-[#111111] hover:opacity-90 cursor-pointer"
                >
                  {t.selectColorLayer}
                </button>
              )
            )}

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => lutInputRef.current?.click()}
                className="flex-1 inline-flex items-center justify-center gap-1 py-1 px-2 rounded-xs text-[10px] font-medium bg-[#E4E4E4] dark:bg-[#242424] text-[#222222] dark:text-[#DCDCDC] hover:dark:bg-[#303030] whitespace-nowrap cursor-pointer"
              >
                <Upload className="w-3 h-3 shrink-0" />
                <span>{t.importCubeLut}</span>
              </button>
              <button
                type="button"
                onClick={handleDownloadSampleCube}
                aria-label={t.downloadSampleCube}
                title={t.downloadSampleCube}
                className="p-1.5 rounded-xs border border-[#CCCCCC] dark:border-[#2E2E2E] text-[#555555] dark:text-[#B5B5B5] hover:border-[#E59A3C] hover:text-[#111111] dark:hover:text-[#F0F0F0] shrink-0 cursor-pointer"
              >
                <Download className="w-3 h-3" />
              </button>
            </div>

            <div className="space-y-1.5 pt-0.5">
              {BUILTIN_LUTS.map((lut) => {
                const isSelected = activeColorClip?.colorGrade?.lutId === lut.id;
                return (
                  <button
                    key={lut.id}
                    type="button"
                    draggable
                    onDragStart={(e) => {
                      e.dataTransfer.setData('application/x-rustcut-lut', lut.id);
                      e.dataTransfer.effectAllowed = 'copy';
                    }}
                    onClick={() => onApplyLutPresetToColorLayer(lut.id)}
                    className={`w-full text-left px-2.5 py-2 rounded border transition-colors cursor-grab active:cursor-grabbing flex items-center justify-between gap-2 ${
                      isSelected
                        ? 'border-[#E59A3C] bg-[#E59A3C]/10'
                        : 'border-[#D4D4D4] dark:border-[#292929] bg-white dark:bg-[#1E1E1E] hover:border-[#999999] dark:hover:border-[#444444]'
                    }`}
                  >
                    <span className="text-[11px] font-medium text-[#1A1A1A] dark:text-[#E5E5E5] truncate">
                      {lut.name}
                    </span>
                    <div className="flex items-center gap-0.5 shrink-0">
                      {lut.swatchColors.map((hex, idx) => (
                        <span
                          key={idx}
                          className="w-3 h-3 rounded-xs border border-black/25"
                          style={{ backgroundColor: hex }}
                        />
                      ))}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* 6. PLUGINS (.rcplug) */}
        {activeTab === 'plugins' && (
          <div className="space-y-2.5">
            <div className="flex items-center justify-between gap-1.5">
              <h2 className="text-[11px] font-semibold text-[#1A1A1A] dark:text-[#DEDEDE]">
                {t.pluginsHeading}
              </h2>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => pluginInputRef.current?.click()}
                  title={t.importPluginFile}
                  aria-label={t.importPluginFile}
                  className="p-1 rounded border border-[#CCCCCC] dark:border-[#2E2E2E] text-[#444444] dark:text-[#BBBBBB] hover:dark:text-[#F0F0F0] cursor-pointer"
                >
                  <FolderOpen className="w-3 h-3" />
                </button>
                <button
                  type="button"
                  onClick={onOpenPluginBuilder}
                  className="flex items-center gap-0.5 px-2 py-0.5 rounded text-[10px] font-semibold bg-[#222222] text-white dark:bg-[#E59A3C] dark:text-[#111111] cursor-pointer whitespace-nowrap"
                >
                  <Plus className="w-3 h-3" />
                  <span>{t.createPlugin.replace('+ ', '')}</span>
                </button>
              </div>
            </div>

            {isAudioClipSelected && (
              <p
                data-testid="plugins-audio-guard"
                className="text-[10px] leading-snug px-2 py-1.5 rounded-xs bg-[#EAEAEA] dark:bg-[#1E1E1E] border border-[#D4D4D4] dark:border-[#2C2C2C] text-[#606060] dark:text-[#969696]"
              >
                {t.pluginVisualOnlyHint}
              </p>
            )}

            <div className="space-y-1.5">
              {plugins.map((plug) => {
                const isAppliedOnClip =
                  canApplyVisualAction && (selectedClip?.activePluginIds.includes(plug.id) ?? false);
                const transitionPid: TransitionType = `plugin:${plug.id}`;
                return (
                  <div
                    key={plug.id}
                    draggable={plug.enabled}
                    onDragStart={(e) => {
                      if (!plug.enabled) return;
                      if (plug.category === 'transition') {
                        e.dataTransfer.setData('application/x-rustcut-transition', transitionPid);
                      } else {
                        e.dataTransfer.setData('application/x-rustcut-plugin', plug.id);
                      }
                      e.dataTransfer.effectAllowed = 'copy';
                    }}
                    className={`p-2 rounded border border-[#D4D4D4] dark:border-[#2A2A2A] bg-white dark:bg-[#1D1D1D] space-y-1.5 ${
                      plug.enabled ? 'cursor-grab active:cursor-grabbing' : 'opacity-70'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <div
                          title={plug.name}
                          className="text-[11px] font-semibold text-[#1A1A1A] dark:text-[#E8E8E8] truncate"
                        >
                          {plug.name}
                        </div>
                        <div className="text-[9px] font-mono-tabular text-[#777777] dark:text-[#868686] truncate">
                          {plug.category} · v{plug.version} · {plug.author}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => onTogglePluginEnabled(plug.id)}
                        className={`text-[10px] font-mono-tabular px-1.5 py-0.5 rounded-xs border cursor-pointer shrink-0 ${
                          plug.enabled
                            ? 'border-[#3D8B5E]/50 text-[#2E7D4F] dark:text-[#6EE7A0] bg-[#3D8B5E]/10'
                            : 'border-[#CCCCCC] dark:border-[#333333] text-[#888888]'
                        }`}
                      >
                        {plug.enabled ? t.pluginEnabled : t.pluginDisabled}
                      </button>
                    </div>

                    <div className="flex items-center gap-1">
                      {plug.category === 'transition' ? (
                        <>
                          <button
                            type="button"
                            disabled={!canApplyVisualAction || !plug.enabled}
                            onClick={() => onApplyTransition('in', transitionPid)}
                            className={`flex-1 py-0.5 px-1.5 rounded-xs text-[10px] font-medium cursor-pointer disabled:cursor-not-allowed whitespace-nowrap ${
                              canApplyVisualAction && selectedClip?.transitionIn === transitionPid
                                ? 'bg-[#E59A3C] text-[#111111]'
                                : 'bg-[#E6E6E6] dark:bg-[#2A2A2A] text-[#222222] dark:text-[#DDDDDD] disabled:opacity-35'
                            }`}
                          >
                            {t.applyAsIn}
                          </button>
                          <button
                            type="button"
                            disabled={!canApplyVisualAction || !plug.enabled}
                            onClick={() => onApplyTransition('out', transitionPid)}
                            className={`flex-1 py-0.5 px-1.5 rounded-xs text-[10px] font-medium cursor-pointer disabled:cursor-not-allowed whitespace-nowrap ${
                              canApplyVisualAction && selectedClip?.transitionOut === transitionPid
                                ? 'bg-[#E59A3C] text-[#111111]'
                                : 'bg-[#E6E6E6] dark:bg-[#2A2A2A] text-[#222222] dark:text-[#DDDDDD] disabled:opacity-35'
                            }`}
                          >
                            {t.applyAsOut}
                          </button>
                        </>
                      ) : (
                        <button
                          type="button"
                          disabled={!canApplyVisualAction || !plug.enabled}
                          onClick={() => onTogglePluginOnSelectedClip(plug.id)}
                          className={`flex-1 py-0.5 px-2 rounded-xs text-[10px] font-medium cursor-pointer disabled:cursor-not-allowed whitespace-nowrap ${
                            isAppliedOnClip
                              ? 'bg-[#E59A3C] text-[#111111]'
                              : 'bg-[#E6E6E6] dark:bg-[#2A2A2A] text-[#222222] dark:text-[#DDDDDD] disabled:opacity-35'
                          }`}
                        >
                          {isAppliedOnClip ? t.removeFromClip : t.applyToClip}
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => onDownloadPlugin(plug)}
                        aria-label={`${t.downloadPluginFile} ${plug.name}`}
                        title={t.downloadPluginFile}
                        className="p-1 rounded-xs border border-[#CCCCCC] dark:border-[#323232] text-[#555555] dark:text-[#B5B5B5] hover:border-[#E59A3C] hover:text-[#111111] dark:hover:text-[#F0F0F0] shrink-0 cursor-pointer"
                      >
                        <Download className="w-3 h-3" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </aside>
  );
};
