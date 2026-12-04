import React, { useRef, useState } from 'react';
import {
  ArrowRightLeft,
  Film,
  FolderOpen,
  LayoutTemplate,
  Palette,
  Plus,
  Puzzle,
  RefreshCw,
  Type,
  Upload,
} from 'lucide-react';
import type {
  Clip,
  RcPlugin,
  LeftPanelTab,
  Locale,
  MediaAsset,
  TemplateDocument,
  TextPresetCategory,
  TextPresetDefinition,
  TransitionType,
} from '../types/editor';
import type { Translations } from '../data/i18n';
import { TEXT_PRESETS, TRANSITION_PRESETS } from '../data/presets';
import { BUILTIN_LUTS, generateSampleCubeLutText } from '../engine/lutParser';

interface LeftLibraryPanelProps {
  widthPx: number;
  activeTab: LeftPanelTab;
  onTabChange: (tab: LeftPanelTab) => void;
  locale: Locale;
  t: Translations;
  templates: TemplateDocument[];
  activeTemplateId?: string;
  onApplyTemplate: (template: TemplateDocument) => void;
  onImportTemplateFile: (file: File) => void;
  onImportProjectFile: (file: File) => void;
  media: MediaAsset[];
  onImportLocalMedia: (files: FileList) => void;
  onAddMediaToTimeline: (asset: MediaAsset) => void;
  videoSlotClips: Clip[];
  selectedClip: Clip | null;
  onReplaceClipMedia: (clipId: string, mediaId: string, mediaName: string) => void;
  onReplaceSlotWithLocalFile: (clipId: string, file: File) => void;
  onAddTextPreset: (preset: TextPresetDefinition) => void;
  onApplyTextPresetToSelected: (preset: TextPresetDefinition) => void;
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
}

export const LeftLibraryPanel: React.FC<LeftLibraryPanelProps> = ({
  widthPx,
  activeTab,
  onTabChange,
  locale,
  t,
  templates,
  activeTemplateId,
  onApplyTemplate,
  onImportTemplateFile,
  onImportProjectFile,
  media,
  onImportLocalMedia,
  onAddMediaToTimeline,
  videoSlotClips,
  selectedClip,
  onReplaceClipMedia,
  onReplaceSlotWithLocalFile,
  onAddTextPreset,
  onApplyTextPresetToSelected,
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
}) => {
  const [textCategory, setTextCategory] = useState<TextPresetCategory>('subtitle');
  const mediaInputRef = useRef<HTMLInputElement>(null);
  const templateInputRef = useRef<HTMLInputElement>(null);
  const projectInputRef = useRef<HTMLInputElement>(null);
  const lutInputRef = useRef<HTMLInputElement>(null);
  const pluginInputRef = useRef<HTMLInputElement>(null);
  const slotFileInputRef = useRef<HTMLInputElement>(null);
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
        accept="video/*,image/*"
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
        ref={projectInputRef}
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
        {/* 1. TEMPLATES */}
        {activeTab === 'templates' && (
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-[11px] font-semibold text-[#1A1A1A] dark:text-[#DEDEDE]">
                {t.templatesHeading}
              </h2>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => templateInputRef.current?.click()}
                  title={t.importTemplateFile}
                  className="px-1.5 py-0.5 rounded text-[10px] font-medium border border-[#CCCCCC] dark:border-[#2E2E2E] text-[#444444] dark:text-[#BBBBBB] hover:border-[#888888] dark:hover:border-[#555555] cursor-pointer"
                >
                  .rctpl
                </button>
                <button
                  type="button"
                  onClick={() => projectInputRef.current?.click()}
                  title={t.importProjectFile}
                  className="px-1.5 py-0.5 rounded text-[10px] font-medium border border-[#CCCCCC] dark:border-[#2E2E2E] text-[#444444] dark:text-[#BBBBBB] hover:border-[#888888] dark:hover:border-[#555555] cursor-pointer"
                >
                  .rcproj
                </button>
              </div>
            </div>

            {/* Active Template Video Slots (Drop Targets!) */}
            {videoSlotClips.length > 0 && (
              <div className="space-y-1.5 pb-3 border-b border-[#DCDCDC] dark:border-[#262626]">
                <div className="text-[10px] font-semibold text-[#666666] dark:text-[#8A8A8A]">
                  {t.activeTemplateSlots}
                </div>
                {videoSlotClips.map((slotClip) => {
                  const currentMedia = media.find((m) => m.id === slotClip.mediaId);
                  const slotTitle =
                    locale === 'id'
                      ? slotClip.slotLabelId ?? slotClip.name
                      : slotClip.slotLabelEn ?? slotClip.name;
                  return (
                    <div
                      key={slotClip.id}
                      onDragOver={(e) => e.preventDefault()}
                      onDrop={(e) => {
                        e.preventDefault();
                        const draggedMediaId = e.dataTransfer.getData('application/x-rustcut-media');
                        if (draggedMediaId) {
                          const found = media.find((m) => m.id === draggedMediaId);
                          if (found) onReplaceClipMedia(slotClip.id, found.id, found.name);
                        } else if (e.dataTransfer.files?.[0]) {
                          onReplaceSlotWithLocalFile(slotClip.id, e.dataTransfer.files[0]);
                        }
                      }}
                      className="flex items-center gap-2 p-1.5 rounded bg-[#EAEAEA] dark:bg-[#202020] border border-[#D4D4D4] dark:border-[#2C2C2C]"
                    >
                      <div className="w-11 h-7 rounded-xs overflow-hidden bg-black shrink-0">
                        {currentMedia?.kind === 'image' ? (
                          <img
                            src={currentMedia.url}
                            alt={currentMedia.name}
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <div className="w-full h-full flex items-center justify-center text-[9px] text-[#777777]">
                            VID
                          </div>
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="text-[11px] font-medium text-[#1A1A1A] dark:text-[#E5E5E5] truncate">
                          {slotTitle}
                        </div>
                        <div className="flex items-center gap-1 mt-0.5">
                          <select
                            aria-label={`${t.replaceSlotMedia} ${slotTitle}`}
                            value={slotClip.mediaId ?? ''}
                            onChange={(e) => {
                              const chosen = media.find((m) => m.id === e.target.value);
                              if (chosen) {
                                onReplaceClipMedia(slotClip.id, chosen.id, chosen.name);
                              }
                            }}
                            className="flex-1 min-w-0 text-[10px] px-1 py-0.5 rounded-xs bg-white dark:bg-[#141414] border border-[#CCCCCC] dark:border-[#323232] text-[#222222] dark:text-[#CCCCCC] outline-none"
                          >
                            {media.map((m) => (
                              <option key={m.id} value={m.id}>
                                {m.name}
                              </option>
                            ))}
                          </select>
                          <button
                            type="button"
                            onClick={() => triggerSlotLocalUpload(slotClip.id)}
                            aria-label={`${t.importLocalMedia} ${slotTitle}`}
                            title={t.importLocalMedia}
                            className="p-1 rounded-xs bg-white dark:bg-[#141414] border border-[#CCCCCC] dark:border-[#323232] text-[#555555] dark:text-[#AAAAAA] hover:text-[#111111] dark:hover:text-[#E59A3C] shrink-0 cursor-pointer"
                          >
                            <RefreshCw className="w-3 h-3" />
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {/* Dense Template Thumbnail Grid */}
            <div className="grid grid-cols-1 gap-2">
              {templates.map((tpl) => {
                const isSelected = tpl.id === activeTemplateId;
                const tplName = locale === 'id' ? tpl.nameId : tpl.nameEn;
                return (
                  <button
                    key={tpl.id}
                    type="button"
                    onClick={() => onApplyTemplate(tpl)}
                    className={`group text-left rounded overflow-hidden border transition-colors cursor-pointer ${
                      isSelected
                        ? 'border-[#E59A3C] bg-[#EAEAEA] dark:bg-[#222222]'
                        : 'border-[#D4D4D4] dark:border-[#2A2A2A] bg-white dark:bg-[#1C1C1C] hover:border-[#999999] dark:hover:border-[#484848]'
                    }`}
                  >
                    {tpl.thumbnailUrl && (
                      <div className="relative h-20 bg-black overflow-hidden">
                        <img
                          src={tpl.thumbnailUrl}
                          alt={tplName}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover"
                        />
                        <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/15 to-transparent" />
                        <div className="absolute bottom-1.5 left-2 right-2 flex items-center justify-between text-[10px] font-mono-tabular text-[#E8E8E8]">
                          <span className="font-sans font-semibold truncate pr-2">{tplName}</span>
                          <span className="shrink-0 opacity-80">{tpl.slots.length}s</span>
                        </div>
                      </div>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* 2. MEDIA BIN (Draggable onto Timeline Clips!) */}
        {activeTab === 'media' && (
          <div className="space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-[11px] font-semibold text-[#1A1A1A] dark:text-[#DEDEDE]">
                {t.mediaHeading}
              </h2>
              <button
                type="button"
                onClick={() => mediaInputRef.current?.click()}
                className="flex items-center gap-1 px-2 py-1 rounded text-[10px] font-semibold bg-[#222222] text-white dark:bg-[#2C2C2C] dark:text-[#EFEFEF] hover:dark:bg-[#383838] cursor-pointer whitespace-nowrap"
              >
                <Upload className="w-3 h-3" />
                <span>{t.importLocalMedia}</span>
              </button>
            </div>

            <div className="text-[10px] text-[#707070] dark:text-[#7E7E7E]">
              {t.dragToTimelineHint}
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
            ) : (
              <div className="grid grid-cols-2 gap-2">
                {media.map((asset) => (
                  <div
                    key={asset.id}
                    draggable
                    onDragStart={(e) => {
                      e.dataTransfer.setData('application/x-rustcut-media', asset.id);
                      e.dataTransfer.effectAllowed = 'copy';
                    }}
                    className="rounded overflow-hidden border border-[#D4D4D4] dark:border-[#2A2A2A] bg-white dark:bg-[#1E1E1E] cursor-grab active:cursor-grabbing"
                  >
                    <div className="relative aspect-video bg-black overflow-hidden">
                      {asset.kind === 'image' ? (
                        <img
                          src={asset.url}
                          alt={asset.name}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <video src={asset.url} muted playsInline className="w-full h-full object-cover" />
                      )}
                      <span className="absolute bottom-1 right-1 text-[9px] font-mono-tabular text-white/90 bg-black/65 px-1 rounded-xs">
                        {asset.width >= 3840 ? '4K' : 'HD'}
                      </span>
                    </div>
                    <div className="p-1.5 space-y-1">
                      <div className="text-[10px] font-medium text-[#1E1E1E] dark:text-[#DCDCDC] truncate">
                        {asset.name}
                      </div>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => onAddMediaToTimeline(asset)}
                          className="flex-1 py-0.5 px-1 rounded-xs text-[10px] font-medium bg-[#E6E6E6] dark:bg-[#2A2A2A] text-[#222222] dark:text-[#DCDCDC] hover:bg-[#D5D5D5] dark:hover:bg-[#363636] whitespace-nowrap cursor-pointer"
                        >
                          {t.addToTimeline}
                        </button>
                        {selectedClip?.type === 'video' && (
                          <button
                            type="button"
                            onClick={() => onReplaceClipMedia(selectedClip.id, asset.id, asset.name)}
                            className="py-0.5 px-1.5 rounded-xs text-[10px] font-medium text-[#B96F12] dark:text-[#E59A3C] border border-[#E59A3C]/40 hover:bg-[#E59A3C]/15 whitespace-nowrap cursor-pointer"
                          >
                            {t.assignToSelected}
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
            </div>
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

            <div className="space-y-2">
              {filteredTextPresets.map((preset) => {
                const label = locale === 'id' ? preset.nameId : preset.nameEn;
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
                    <div className="h-14 bg-[#101010] flex flex-col items-center justify-center px-2.5 text-center overflow-hidden">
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
                    <div className="px-2 py-1.5 flex items-center justify-between gap-1.5">
                      <span className="text-[11px] font-medium text-[#222222] dark:text-[#DDDDDD] truncate">
                        {label}
                      </span>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => onAddTextPreset(preset)}
                          className="px-2 py-0.5 rounded-xs text-[10px] font-semibold bg-[#E5E5E5] dark:bg-[#2C2C2C] text-[#1A1A1A] dark:text-[#EAEAEA] hover:bg-[#D4D4D4] dark:hover:bg-[#3A3A3A] whitespace-nowrap cursor-pointer"
                        >
                          {t.addTextAtPlayhead}
                        </button>
                        {selectedClip?.type === 'text' && (
                          <button
                            type="button"
                            onClick={() => onApplyTextPresetToSelected(preset)}
                            className="px-2 py-0.5 rounded-xs text-[10px] font-medium text-[#B96F12] dark:text-[#E59A3C] border border-[#E59A3C]/40 hover:bg-[#E59A3C]/15 whitespace-nowrap cursor-pointer"
                          >
                            {t.applyStyleToSelected}
                          </button>
                        )}
                      </div>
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
              <span className="text-[10px] text-[#707070] dark:text-[#848484] truncate max-w-[120px]">
                {selectedClip ? selectedClip.name : t.noClipSelectedForTransition}
              </span>
            </div>

            <div className="space-y-1">
              {TRANSITION_PRESETS.map((tr) => (
                <div
                  key={tr.id}
                  draggable
                  onDragStart={(e) => {
                    e.dataTransfer.setData('application/x-rustcut-transition', tr.id);
                    e.dataTransfer.effectAllowed = 'copy';
                  }}
                  className="px-2 py-1.5 rounded bg-[#EAEAEA] dark:bg-[#202020] border border-[#D8D8D8] dark:border-[#2B2B2B] flex items-center justify-between gap-2 cursor-grab active:cursor-grabbing"
                >
                  <span className="text-[11px] font-medium text-[#1E1E1E] dark:text-[#E0E0E0] truncate">
                    {locale === 'id' ? tr.nameId : tr.nameEn}
                  </span>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      disabled={!selectedClip}
                      onClick={() => onApplyTransition('in', tr.id)}
                      className={`px-2 py-0.5 rounded-xs text-[10px] font-medium transition-colors whitespace-nowrap cursor-pointer ${
                        selectedClip?.transitionIn === tr.id
                          ? 'bg-[#222222] text-white dark:bg-[#E59A3C] dark:text-[#111111]'
                          : 'bg-white dark:bg-[#161616] border border-[#CCCCCC] dark:border-[#323232] text-[#444444] dark:text-[#BBBBBB] disabled:opacity-35'
                      }`}
                    >
                      {t.applyAsIn}
                    </button>
                    <button
                      type="button"
                      disabled={!selectedClip}
                      onClick={() => onApplyTransition('out', tr.id)}
                      className={`px-2 py-0.5 rounded-xs text-[10px] font-medium transition-colors whitespace-nowrap cursor-pointer ${
                        selectedClip?.transitionOut === tr.id
                          ? 'bg-[#222222] text-white dark:bg-[#E59A3C] dark:text-[#111111]'
                          : 'bg-white dark:bg-[#161616] border border-[#CCCCCC] dark:border-[#323232] text-[#444444] dark:text-[#BBBBBB] disabled:opacity-35'
                      }`}
                    >
                      {t.applyAsOut}
                    </button>
                  </div>
                </div>
              ))}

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
                    className="px-2 py-1.5 rounded bg-[#E59A3C]/10 border border-[#E59A3C]/35 flex items-center justify-between gap-2 cursor-grab active:cursor-grabbing"
                  >
                    <span className="text-[11px] font-medium text-[#1E1E1E] dark:text-[#F0D5B0] truncate">
                      {plug.name}
                    </span>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        disabled={!selectedClip}
                        onClick={() => onApplyTransition('in', pid)}
                        className={`px-2 py-0.5 rounded-xs text-[10px] font-medium cursor-pointer ${
                          selectedClip?.transitionIn === pid
                            ? 'bg-[#E59A3C] text-[#111111]'
                            : 'bg-white dark:bg-[#161616] text-[#444444] dark:text-[#CCCCCC] disabled:opacity-35'
                        }`}
                      >
                        {t.applyAsIn}
                      </button>
                      <button
                        type="button"
                        disabled={!selectedClip}
                        onClick={() => onApplyTransition('out', pid)}
                        className={`px-2 py-0.5 rounded-xs text-[10px] font-medium cursor-pointer ${
                          selectedClip?.transitionOut === pid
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

            <div className="grid grid-cols-2 gap-1.5">
              {activeColorClip && (
                <button
                  type="button"
                  onClick={() => onSelectClip(activeColorClip.id)}
                  className="col-span-2 py-1.5 px-2 rounded text-[11px] font-semibold bg-[#E59A3C] text-[#111111] hover:opacity-90 cursor-pointer"
                >
                  {t.selectColorLayer}
                </button>
              )}
              <button
                type="button"
                onClick={() => lutInputRef.current?.click()}
                className="py-1 px-2 rounded text-[10px] font-medium bg-[#E4E4E4] dark:bg-[#242424] text-[#222222] dark:text-[#DCDCDC] hover:dark:bg-[#303030] whitespace-nowrap cursor-pointer"
              >
                {t.importCubeLut}
              </button>
              <button
                type="button"
                onClick={handleDownloadSampleCube}
                className="py-1 px-2 rounded text-[10px] font-medium border border-[#CCCCCC] dark:border-[#2E2E2E] text-[#444444] dark:text-[#B5B5B5] whitespace-nowrap cursor-pointer"
              >
                {t.downloadSampleCube}
              </button>
            </div>

            <div className="space-y-1.5 pt-1">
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

            <div className="space-y-1.5">
              {plugins.map((plug) => {
                const isAppliedOnClip =
                  selectedClip?.activePluginIds.includes(plug.id) ?? false;
                return (
                  <div
                    key={plug.id}
                    draggable={plug.enabled}
                    onDragStart={(e) => {
                      if (!plug.enabled) return;
                      if (plug.category === 'transition') {
                        e.dataTransfer.setData('application/x-rustcut-transition', `plugin:${plug.id}`);
                      } else {
                        e.dataTransfer.setData('application/x-rustcut-plugin', plug.id);
                      }
                      e.dataTransfer.effectAllowed = 'copy';
                    }}
                    className={`p-2 rounded border border-[#D4D4D4] dark:border-[#2A2A2A] bg-white dark:bg-[#1D1D1D] space-y-1.5 ${
                      plug.enabled ? 'cursor-grab active:cursor-grabbing' : ''
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <div className="text-[11px] font-semibold text-[#1A1A1A] dark:text-[#E8E8E8] truncate">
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

                    <div className="flex items-center gap-1.5">
                      {plug.category !== 'transition' && (
                        <button
                          type="button"
                          disabled={!selectedClip || !plug.enabled}
                          onClick={() => onTogglePluginOnSelectedClip(plug.id)}
                          className={`flex-1 py-0.5 px-2 rounded-xs text-[10px] font-medium cursor-pointer whitespace-nowrap ${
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
                        className="py-0.5 px-2 rounded-xs text-[10px] font-medium border border-[#CCCCCC] dark:border-[#323232] text-[#555555] dark:text-[#B5B5B5] whitespace-nowrap cursor-pointer"
                      >
                        {t.downloadPluginFile}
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
