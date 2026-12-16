import React, { useEffect, useRef, useState } from 'react';
import { AlertTriangle, LayoutTemplate, Upload, X } from 'lucide-react';
import type { Locale, TemplateDocument } from '../types/editor';
import type { Translations } from '../data/i18n';

interface TemplateGalleryModalProps {
  open: boolean;
  templates: TemplateDocument[];
  activeTemplateId?: string;
  hasExistingClips: boolean;
  locale: Locale;
  t: Translations;
  onClose: () => void;
  onApplyTemplate: (template: TemplateDocument) => void;
  onImportTemplateFile: (file: File) => void;
}

export const TemplateGalleryModal: React.FC<TemplateGalleryModalProps> = ({
  open,
  templates,
  activeTemplateId,
  hasExistingClips,
  locale,
  t,
  onClose,
  onApplyTemplate,
  onImportTemplateFile,
}) => {
  const [selectedCategory, setSelectedCategory] = useState<'all' | TemplateDocument['category']>(
    'all'
  );
  const [pendingTemplate, setPendingTemplate] = useState<TemplateDocument | null>(null);
  const tplInputRef = useRef<HTMLInputElement>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  const wasOpenRef = useRef(open);

  useEffect(() => {
    if (wasOpenRef.current && !open) {
      setPendingTemplate(null);
      setSelectedCategory('all');
    }
    wasOpenRef.current = open;
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (pendingTemplate) {
          setPendingTemplate(null);
        } else {
          onCloseRef.current();
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, pendingTemplate]);

  if (!open) return null;

  const categories: Array<{ id: 'all' | TemplateDocument['category']; label: string }> = [
    { id: 'all', label: t.catAll },
    { id: 'homily', label: t.catHomily },
    { id: 'cinematic', label: t.catCinematic },
    { id: 'promo', label: t.catPromo },
    { id: 'broadcast', label: t.catBroadcast },
    { id: 'social', label: t.catSocial },
  ];

  const filteredTemplates =
    selectedCategory === 'all'
      ? templates
      : templates.filter((tpl) => tpl.category === selectedCategory);

  const handleCardClick = (tpl: TemplateDocument) => {
    if (!hasExistingClips) {
      onApplyTemplate(tpl);
      onClose();
      return;
    }
    setPendingTemplate(tpl);
  };

  const handleConfirmApply = () => {
    if (!pendingTemplate) return;
    onApplyTemplate(pendingTemplate);
    setPendingTemplate(null);
    onClose();
  };

  const pendingName = pendingTemplate
    ? locale === 'id'
      ? pendingTemplate.nameId
      : pendingTemplate.nameEn
    : '';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={t.templateGalleryTitle}
      data-testid="template-gallery-modal"
      onClick={onClose}
      className="fixed inset-0 z-50 bg-black/70 backdrop-blur-[2px] flex items-center justify-center p-4 sm:p-6 select-none"
    >
      <input
        ref={tplInputRef}
        type="file"
        accept=".rctpl,.kctpl,.json"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) {
            onImportTemplateFile(f);
            onClose();
          }
          e.target.value = '';
        }}
      />

      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-4xl max-h-[86vh] flex flex-col rounded border border-[#CCCCCC] dark:border-[#2C2C2C] bg-[#F2F2F2] dark:bg-[#161616] text-[#1A1A1A] dark:text-[#E5E5E5] shadow-2xl overflow-hidden"
      >
        {/* Header */}
        <header className="shrink-0 px-5 py-3.5 border-b border-[#DCDCDC] dark:border-[#252525] bg-[#EAEAEA] dark:bg-[#1A1A1A] flex items-center justify-between gap-4">
          <div className="min-w-0">
            <h2 className="text-sm font-semibold tracking-tight text-[#111111] dark:text-[#F2F2F2]">
              {t.templateGalleryTitle}
            </h2>
            <p className="text-[11px] text-[#606060] dark:text-[#8E8E8E] mt-0.5">
              {t.templateGallerySubtitle}
            </p>
          </div>
          <button
            type="button"
            data-testid="btn-close-template-gallery"
            onClick={onClose}
            aria-label={t.cancelBtn}
            className="p-1.5 rounded text-[#555555] dark:text-[#9A9A9A] hover:bg-[#DADADA] dark:hover:bg-[#282828] hover:text-[#111111] dark:hover:text-[#F0F0F0] transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </header>

        {/* Category Filter Bar */}
        <div className="shrink-0 px-5 py-2.5 border-b border-[#E0E0E0] dark:border-[#222222] bg-[#EEEEEE] dark:bg-[#141414] flex flex-wrap items-center justify-between gap-3">
          <div
            role="group"
            aria-label="Template categories"
            className="flex items-center gap-1 p-0.5 rounded bg-[#E2E2E2] dark:bg-[#1B1B1B] border border-[#D4D4D4] dark:border-[#292929]"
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

          <button
            type="button"
            onClick={() => tplInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded text-[11px] font-medium border border-[#CCCCCC] dark:border-[#323232] bg-white dark:bg-[#1E1E1E] text-[#333333] dark:text-[#CCCCCC] hover:border-[#888888] dark:hover:border-[#E59A3C] transition-colors cursor-pointer"
          >
            <Upload className="w-3.5 h-3.5" />
            <span>{t.importTemplateFile}</span>
          </button>
        </div>

        {/* Scrollable 3-Column Gallery Grid */}
        <div className="flex-1 min-h-0 overflow-y-auto p-5">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {filteredTemplates.map((tpl) => {
              const name = locale === 'id' ? tpl.nameId : tpl.nameEn;
              const desc = locale === 'id' ? tpl.descriptionId : tpl.descriptionEn;
              const totalSec = tpl.slots.reduce((acc, s) => acc + s.duration, 0);
              const isCurrent = tpl.id === activeTemplateId;
              const isPending = pendingTemplate?.id === tpl.id;

              return (
                <button
                  key={tpl.id}
                  type="button"
                  data-testid={`gallery-template-${tpl.id}`}
                  onClick={() => handleCardClick(tpl)}
                  className={`group text-left rounded overflow-hidden border bg-white dark:bg-[#1B1B1B] transition-colors cursor-pointer flex flex-col ${
                    isPending
                      ? 'border-[#E59A3C] ring-1 ring-[#E59A3C]/60'
                      : isCurrent
                        ? 'border-[#B96F12]/70 dark:border-[#E59A3C]/60 hover:border-[#E59A3C]'
                        : 'border-[#D4D4D4] dark:border-[#292929] hover:border-[#888888] dark:hover:border-[#E59A3C]/70'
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
                    {isCurrent && (
                      <span className="absolute top-2 left-2.5 px-1.5 py-0.5 rounded-xs text-[9px] font-mono-tabular font-semibold uppercase tracking-wide bg-[#E59A3C] text-[#111111]">
                        {locale === 'id' ? 'Aktif' : 'Active'}
                      </span>
                    )}
                    <div className="absolute bottom-2 left-2.5 right-2.5 flex items-center justify-between text-[10px] font-mono-tabular text-[#E5E5E5]">
                      <span>
                        {tpl.slots.length} slot · {totalSec.toFixed(1)}s
                      </span>
                      <span>
                        {tpl.settings.resolutionId.replace('-', ' ').toUpperCase()} ·{' '}
                        {tpl.settings.fps}fps
                      </span>
                    </div>
                  </div>

                  <div className="p-3 space-y-1 flex-1">
                    <div className="text-[12.5px] font-semibold text-[#161616] dark:text-[#EDEDED] group-hover:text-[#B96F12] dark:group-hover:text-[#E59A3C] transition-colors">
                      {name}
                    </div>
                    <p className="text-[11px] leading-snug text-[#666666] dark:text-[#8C8C8C] line-clamp-2">
                      {desc}
                    </p>
                  </div>
                </button>
              );
            })}

            {/* Balanced Dashed Card: Import Custom .rctpl */}
            {selectedCategory === 'all' && (
              <button
                type="button"
                onClick={() => tplInputRef.current?.click()}
                className="group text-left rounded overflow-hidden border border-dashed border-[#C6C6C6] dark:border-[#323232] bg-[#EAEAEA]/60 dark:bg-[#141414] hover:border-[#B96F12] dark:hover:border-[#E59A3C]/75 hover:bg-white dark:hover:bg-[#1B1B1B] transition-colors cursor-pointer flex flex-col justify-between min-h-[195px] p-4"
              >
                <div className="w-8 h-8 rounded flex items-center justify-center bg-[#DFDFDF] dark:bg-[#222222] text-[#666666] dark:text-[#9A9A9A] group-hover:text-[#B96F12] dark:group-hover:text-[#E59A3C] transition-colors">
                  <Upload className="w-4 h-4" />
                </div>
                <div className="space-y-1 mt-5">
                  <div className="text-[12.5px] font-semibold text-[#1A1A1A] dark:text-[#E6E6E6] group-hover:text-[#B96F12] dark:group-hover:text-[#E59A3C] transition-colors">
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

        {/* Destructive Overwrite Confirmation Footer */}
        {pendingTemplate && (
          <div
            data-testid="template-overwrite-confirm-bar"
            className="shrink-0 px-5 py-3 border-t border-[#D8A559]/50 dark:border-[#E59A3C]/40 bg-[#FBF4E8] dark:bg-[#241D14] flex flex-wrap items-center justify-between gap-3"
          >
            <div className="flex items-start gap-2.5 min-w-0 flex-1">
              <AlertTriangle className="w-4 h-4 text-[#B96F12] dark:text-[#E59A3C] shrink-0 mt-0.5" />
              <div className="min-w-0">
                <div className="text-xs font-semibold text-[#2A1D0B] dark:text-[#F5E7CE]">
                  {t.confirmApplyTemplateTitle}: {pendingName}
                </div>
                <p className="text-[11px] text-[#6E532C] dark:text-[#C9B391] mt-0.5">
                  {t.confirmApplyTemplateDesc}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                data-testid="btn-cancel-apply-template"
                onClick={() => setPendingTemplate(null)}
                className="px-3 py-1.5 rounded-xs text-xs font-medium border border-[#CCCCCC] dark:border-[#3A3A3A] bg-white dark:bg-[#1E1E1E] text-[#333333] dark:text-[#CCCCCC] hover:bg-[#EAEAEA] dark:hover:bg-[#2A2A2A] cursor-pointer"
              >
                {t.cancelBtn}
              </button>
              <button
                type="button"
                data-testid="btn-confirm-apply-template"
                onClick={handleConfirmApply}
                className="px-3 py-1.5 rounded-xs text-xs font-semibold bg-[#E59A3C] text-[#111111] hover:opacity-90 cursor-pointer"
              >
                {t.confirmApplyTemplateBtn}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
