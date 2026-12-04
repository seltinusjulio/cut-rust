import React, { useState } from 'react';
import { Download, X } from 'lucide-react';
import type { RcPlugin, PluginCategory } from '../types/editor';
import type { Translations } from '../data/i18n';

interface PluginBuilderModalProps {
  open: boolean;
  onClose: () => void;
  onCreatePlugin: (plugin: RcPlugin) => void;
  t: Translations;
}

export const PluginBuilderModal: React.FC<PluginBuilderModalProps> = ({
  open,
  onClose,
  onCreatePlugin,
  t,
}) => {
  const [name, setName] = useState('Cinema Warm Halation');
  const [author, setAuthor] = useState('RustCut Developer');
  const [category, setCategory] = useState<PluginCategory>('effect');
  const [description, setDescription] = useState('Custom third-party visual shader effect.');
  const [scanlineIntensity, setScanlineIntensity] = useState(0);
  const [chromaticShift, setChromaticShift] = useState(2);
  const [halationStrength, setHalationStrength] = useState(0.45);
  const [letterboxRatio, setLetterboxRatio] = useState(0.1);
  const [errorMsg, setErrorMsg] = useState('');

  if (!open) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !author.trim()) {
      setErrorMsg('Plugin name and author are required.');
      return;
    }

    const slug = name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '');

    const plugin: RcPlugin = {
      fileType: 'rustcut-plugin',
      schemaVersion: '1.0.0',
      id: `plug-${slug || 'custom'}-${Date.now().toString().slice(-4)}`,
      name: name.trim(),
      author: author.trim(),
      version: '1.0.0',
      category,
      descriptionId: description.trim() || name.trim(),
      descriptionEn: description.trim() || name.trim(),
      enabled: true,
      builtIn: false,
      config: {
        scanlineIntensity,
        chromaticShift,
        halationStrength,
        letterboxRatio,
        glitchBlocks: category === 'transition' ? 0.65 : undefined,
      },
    };

    setErrorMsg('');
    onCreatePlugin(plugin);
    onClose();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={t.pluginModalTitle}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded border border-[#CCCCCC] dark:border-[#2E2E2E] bg-[#F7F7F7] dark:bg-[#191919] shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="h-10 px-4 flex items-center justify-between border-b border-[#DCDCDC] dark:border-[#282828] bg-[#EFEFEF] dark:bg-[#151515]">
          <h2 className="text-xs font-semibold text-[#161616] dark:text-[#EBEBEB]">
            {t.pluginModalTitle}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label={`${t.close} dialog`}
            className="p-1 rounded text-[#666666] dark:text-[#999999] hover:text-[#111111] dark:hover:text-[#F0F0F0] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-3.5">
          <div className="space-y-1">
            <label
              htmlFor="plug-name"
              className="block text-xs font-medium text-[#333333] dark:text-[#CCCCCC]"
            >
              {t.pluginNameLabel}
            </label>
            <input
              id="plug-name"
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full text-xs px-2.5 py-1.5 rounded bg-white dark:bg-[#121212] border border-[#CCCCCC] dark:border-[#303030] text-[#161616] dark:text-[#EAEAEA] outline-none focus:border-[#E59A3C]"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <label
                htmlFor="plug-author"
                className="block text-xs font-medium text-[#333333] dark:text-[#CCCCCC]"
              >
                {t.pluginAuthorLabel}
              </label>
              <input
                id="plug-author"
                type="text"
                value={author}
                onChange={(e) => setAuthor(e.target.value)}
                className="w-full text-xs px-2.5 py-1.5 rounded bg-white dark:bg-[#121212] border border-[#CCCCCC] dark:border-[#303030] text-[#161616] dark:text-[#EAEAEA] outline-none focus:border-[#E59A3C]"
              />
            </div>

            <div className="space-y-1">
              <label
                htmlFor="plug-category"
                className="block text-xs font-medium text-[#333333] dark:text-[#CCCCCC]"
              >
                {t.pluginCategoryLabel}
              </label>
              <select
                id="plug-category"
                value={category}
                onChange={(e) => setCategory(e.target.value as PluginCategory)}
                className="w-full text-xs px-2.5 py-1.5 rounded bg-white dark:bg-[#121212] border border-[#CCCCCC] dark:border-[#303030] text-[#161616] dark:text-[#EAEAEA] outline-none focus:border-[#E59A3C]"
              >
                <option value="effect">Visual Effect</option>
                <option value="lut-filter">Color Filter</option>
                <option value="transition">Transition</option>
              </select>
            </div>
          </div>

          <div className="space-y-1">
            <label
              htmlFor="plug-desc"
              className="block text-xs font-medium text-[#333333] dark:text-[#CCCCCC]"
            >
              {t.pluginDescLabel}
            </label>
            <input
              id="plug-desc"
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full text-xs px-2.5 py-1.5 rounded bg-white dark:bg-[#121212] border border-[#CCCCCC] dark:border-[#303030] text-[#161616] dark:text-[#EAEAEA] outline-none focus:border-[#E59A3C]"
            />
          </div>

          <div className="grid grid-cols-2 gap-3 pt-1">
            <label className="space-y-1 text-[11px] text-[#555555] dark:text-[#969696]">
              <div className="flex justify-between font-mono-tabular">
                <span>{t.pluginHalationLabel}</span>
                <span>{Math.round(halationStrength * 100)}%</span>
              </div>
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={halationStrength}
                onChange={(e) => setHalationStrength(Number.parseFloat(e.target.value))}
                className="w-full nle-slider bg-[#CCCCCC] dark:bg-[#2C2C2C]"
              />
            </label>
            <label className="space-y-1 text-[11px] text-[#555555] dark:text-[#969696]">
              <div className="flex justify-between font-mono-tabular">
                <span>{t.pluginLetterboxLabel}</span>
                <span>{Math.round(letterboxRatio * 100)}%</span>
              </div>
              <input
                type="range"
                min={0}
                max={0.22}
                step={0.01}
                value={letterboxRatio}
                onChange={(e) => setLetterboxRatio(Number.parseFloat(e.target.value))}
                className="w-full nle-slider bg-[#CCCCCC] dark:bg-[#2C2C2C]"
              />
            </label>
            <label className="space-y-1 text-[11px] text-[#555555] dark:text-[#969696]">
              <div className="flex justify-between font-mono-tabular">
                <span>{t.pluginScanlineLabel}</span>
                <span>{Math.round(scanlineIntensity * 100)}%</span>
              </div>
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={scanlineIntensity}
                onChange={(e) => setScanlineIntensity(Number.parseFloat(e.target.value))}
                className="w-full nle-slider bg-[#CCCCCC] dark:bg-[#2C2C2C]"
              />
            </label>
            <label className="space-y-1 text-[11px] text-[#555555] dark:text-[#969696]">
              <div className="flex justify-between font-mono-tabular">
                <span>{t.pluginChromaticLabel}</span>
                <span>{chromaticShift}px</span>
              </div>
              <input
                type="range"
                min={0}
                max={10}
                step={1}
                value={chromaticShift}
                onChange={(e) => setChromaticShift(Number.parseInt(e.target.value, 10))}
                className="w-full nle-slider bg-[#CCCCCC] dark:bg-[#2C2C2C]"
              />
            </label>
          </div>

          {errorMsg && <p className="text-xs text-red-500">{errorMsg}</p>}

          <div className="pt-2 flex justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-1.5 rounded text-xs font-medium text-[#555555] dark:text-[#BBBBBB] hover:bg-[#E5E5E5] dark:hover:bg-[#262626] cursor-pointer"
            >
              {t.close}
            </button>
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded text-xs font-semibold bg-[#222222] text-white dark:bg-[#E59A3C] dark:text-[#111111] hover:opacity-90 transition-opacity cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>{t.installAndDownloadPlugin}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
