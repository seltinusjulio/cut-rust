import React from 'react';
import { Keyboard, X } from 'lucide-react';
import type { Locale } from '../types/editor';
import type { Translations } from '../data/i18n';
import { KEYBOARD_SHORTCUTS } from '../engine/shortcuts';

interface ShortcutsModalProps {
  open: boolean;
  onClose: () => void;
  locale: Locale;
  t: Translations;
}

export const ShortcutsModal: React.FC<ShortcutsModalProps> = ({
  open,
  onClose,
  locale,
  t,
}) => {
  if (!open) return null;

  const sections: Array<{
    id: 'playback' | 'timeline' | 'workspace';
    title: string;
  }> = [
    { id: 'playback', title: locale === 'id' ? 'Pemutaran & Monitor' : 'Playback & Monitor' },
    { id: 'timeline', title: locale === 'id' ? 'Penyuntingan Timeline' : 'Timeline Editing' },
    { id: 'workspace', title: locale === 'id' ? 'Ruang Kerja & Berkas' : 'Workspace & Files' },
  ];

  const mouseTips =
    locale === 'id'
      ? [
          { keys: 'Scroll di Timeline', desc: 'Geser timeline ke kiri / kanan' },
          { keys: 'Ctrl + Scroll (Timeline)', desc: 'Zoom timeline terpusat di kursor' },
          { keys: 'Ctrl / Shift + Klik Klip', desc: 'Pilih banyak klip (Multi-Select) & geser bersamaan' },
          { keys: 'Seret Area Kosong Timeline', desc: 'Seleksi kotak (Marquee) banyak klip sekaligus' },
          { keys: 'Scroll di Monitor', desc: 'Scrubbing presisi per frame (Shift = 5f)' },
          { keys: 'Klik Kanan Marker', desc: 'Hapus penanda (Marker) pada penggaris waktu' },
        ]
      : [
          { keys: 'Scroll on Timeline', desc: 'Pan timeline horizontally' },
          { keys: 'Ctrl + Scroll (Timeline)', desc: 'Cursor-anchored timeline zoom' },
          { keys: 'Ctrl / Shift + Click Clip', desc: 'Multi-select clips and group drag together' },
          { keys: 'Drag Empty Timeline Area', desc: 'Marquee box select multiple clips at once' },
          { keys: 'Scroll on Monitor', desc: 'Frame-accurate scrub (Shift = 5f)' },
          { keys: 'Right-Click Marker', desc: 'Remove marker pin from time ruler' },
        ];

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={t.shortcutsModalTitle}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-4xl max-h-[84vh] rounded border border-[#CCCCCC] dark:border-[#2E2E2E] bg-[#F7F7F7] dark:bg-[#191919] shadow-2xl overflow-hidden flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="h-10 shrink-0 px-4 flex items-center justify-between border-b border-[#DCDCDC] dark:border-[#282828] bg-[#EFEFEF] dark:bg-[#151515]">
          <div className="flex items-center gap-2">
            <Keyboard className="w-3.5 h-3.5 text-[#B96F12] dark:text-[#E59A3C]" />
            <h2 className="text-xs font-semibold text-[#161616] dark:text-[#EBEBEB]">
              {t.shortcutsModalTitle}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={`${t.close} ${t.shortcutsModalTitle}`}
            className="p-1 rounded text-[#666666] dark:text-[#999999] hover:text-[#111111] dark:hover:text-[#F0F0F0] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {sections.map((sec) => {
              const items = KEYBOARD_SHORTCUTS.filter((s) => s.category === sec.id);
              return (
                <div key={sec.id} className="space-y-2">
                  <h3 className="text-[11px] font-semibold text-[#555555] dark:text-[#969696] pb-1 border-b border-[#DCDCDC] dark:border-[#262626]">
                    {sec.title}
                  </h3>
                  <div className="space-y-1.5">
                    {items.map((item) => (
                      <div
                        key={item.id}
                        className="flex items-center justify-between gap-2 text-[11px]"
                      >
                        <span className="text-[#333333] dark:text-[#CCCCCC] truncate">
                          {locale === 'id' ? item.labelId : item.labelEn}
                        </span>
                        <div className="flex items-center gap-1 shrink-0">
                          {item.keys.map((k) => (
                            <kbd
                              key={k}
                              className="px-1.5 py-0.5 rounded-xs text-[10px] font-mono-tabular bg-white dark:bg-[#121212] border border-[#CCCCCC] dark:border-[#323232] text-[#1A1A1A] dark:text-[#E59A3C]"
                            >
                              {k}
                            </kbd>
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>

          {/* Mouse, Scroll & Drag-and-Drop Reference */}
          <div className="space-y-2 pt-3 border-t border-[#DCDCDC] dark:border-[#262626]">
            <h3 className="text-[11px] font-semibold text-[#555555] dark:text-[#969696]">
              {locale === 'id' ? 'Scroll, Mouse & Drag-and-Drop' : 'Scroll, Mouse & Drag-and-Drop'}
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
              {mouseTips.map((tip) => (
                <div
                  key={tip.keys}
                  className="p-2.5 rounded border border-[#DCDCDC] dark:border-[#282828] bg-white dark:bg-[#141414] space-y-0.5"
                >
                  <div className="text-[10px] font-mono-tabular font-semibold text-[#B96F12] dark:text-[#E59A3C]">
                    {tip.keys}
                  </div>
                  <div className="text-[11px] text-[#444444] dark:text-[#BBBBBB]">{tip.desc}</div>
                </div>
              ))}
            </div>
          </div>
        </div>

        <div className="h-10 shrink-0 px-4 flex items-center justify-end border-t border-[#DCDCDC] dark:border-[#282828] bg-[#EFEFEF] dark:bg-[#151515]">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-1 rounded text-xs font-semibold bg-[#222222] text-[#F5F5F5] dark:bg-[#E59A3C] dark:text-[#111111] hover:opacity-90 cursor-pointer"
          >
            {t.close}
          </button>
        </div>
      </div>
    </div>
  );
};
