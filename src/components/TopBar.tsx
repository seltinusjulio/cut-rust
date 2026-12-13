import React, { useEffect, useRef, useState } from 'react';
import {
  Download,
  Home,
  Keyboard,
  PanelBottom,
  PanelLeft,
  PanelRight,
  Redo2,
  ShieldCheck,
  Undo2,
} from 'lucide-react';
import type { Translations } from '../data/i18n';

interface TopBarProps {
  projectName: string;
  hasUnsavedChanges: boolean;
  onProjectNameChange: (name: string) => void;
  canUndo: boolean;
  canRedo: boolean;
  onUndo: () => void;
  onRedo: () => void;
  leftCollapsed: boolean;
  onToggleLeft: () => void;
  rightCollapsed: boolean;
  onToggleRight: () => void;
  timelineCollapsed: boolean;
  onToggleTimeline: () => void;
  onGoHome: () => void;
  onNewBlankProject: () => void;
  onOpenProjectFile: (file: File) => void;
  onOpenTemplateGallery: () => void;
  onSaveProject: () => void;
  onSaveTemplate: () => void;
  onOpenSettings: () => void;
  onOpenShortcuts: () => void;
  automationDrawerOpen: boolean;
  onToggleAutomationDrawer: () => void;
  onOpenSchemaModal: () => void;
  auditErrorCount: number;
  auditWarningCount: number;
  onOpenExportModal: (tab?: 'video' | 'files') => void;
  t: Translations;
}

export const TopBar: React.FC<TopBarProps> = ({
  projectName,
  hasUnsavedChanges,
  onProjectNameChange,
  canUndo,
  canRedo,
  onUndo,
  onRedo,
  leftCollapsed,
  onToggleLeft,
  rightCollapsed,
  onToggleRight,
  timelineCollapsed,
  onToggleTimeline,
  onGoHome,
  onNewBlankProject,
  onOpenProjectFile,
  onOpenTemplateGallery,
  onSaveProject,
  onSaveTemplate,
  onOpenSettings,
  onOpenShortcuts,
  automationDrawerOpen,
  onToggleAutomationDrawer,
  onOpenSchemaModal,
  auditErrorCount,
  auditWarningCount,
  onOpenExportModal,
  t,
}) => {
  const [fileMenuOpen, setFileMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const openProjectInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!fileMenuOpen) return;
    const onOutside = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setFileMenuOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        setFileMenuOpen(false);
      }
    };
    window.addEventListener('mousedown', onOutside);
    window.addEventListener('keydown', onKeyDown, true);
    return () => {
      window.removeEventListener('mousedown', onOutside);
      window.removeEventListener('keydown', onKeyDown, true);
    };
  }, [fileMenuOpen]);

  return (
    <header className="h-10 shrink-0 flex items-center justify-between gap-4 px-3 border-b border-[#D6D6D6] dark:border-[#242424] bg-[#EBEBEB] dark:bg-[#161616] select-none">
      <input
        ref={openProjectInputRef}
        type="file"
        accept=".rcproj,.kcproj,.json"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) onOpenProjectFile(f);
          e.target.value = '';
        }}
      />

      {/* Left: Desktop Menu Strip + Undo/Redo */}
      <div className="flex items-center gap-1 min-w-0">
        <button
          type="button"
          onClick={onGoHome}
          aria-label={t.menuHome}
          title={t.menuHome}
          className="p-1.5 rounded text-[#555555] dark:text-[#A0A0A0] hover:bg-[#DCDCDC] dark:hover:bg-[#242424] hover:text-[#111111] dark:hover:text-[#F0F0F0] transition-colors cursor-pointer"
        >
          <Home className="w-3.5 h-3.5" />
        </button>

        {/* Native File Menu */}
        <div ref={menuRef} className="relative">
          <button
            type="button"
            data-testid="btn-file-menu"
            onClick={() => setFileMenuOpen((v) => !v)}
            aria-expanded={fileMenuOpen}
            className="px-2 py-1 rounded text-xs font-medium text-[#2A2A2A] dark:text-[#CCCCCC] hover:bg-[#DCDCDC] dark:hover:bg-[#242424] transition-colors whitespace-nowrap cursor-pointer"
          >
            {t.menuFile}
          </button>

          {fileMenuOpen && (
            <div
              role="menu"
              data-testid="file-dropdown-menu"
              className="absolute left-0 top-full mt-1 w-56 py-1 rounded border border-[#CCCCCC] dark:border-[#2E2E2E] bg-[#F8F8F8] dark:bg-[#1D1D1D] shadow-xl z-40"
            >
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setFileMenuOpen(false);
                  onGoHome();
                }}
                className="w-full text-left px-3 py-1.5 text-xs text-[#222222] dark:text-[#DCDCDC] hover:bg-[#E5E5E5] dark:hover:bg-[#2A2A2A] cursor-pointer"
              >
                {t.menuHome}
              </button>
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setFileMenuOpen(false);
                  onNewBlankProject();
                }}
                className="w-full text-left px-3 py-1.5 text-xs text-[#222222] dark:text-[#DCDCDC] hover:bg-[#E5E5E5] dark:hover:bg-[#2A2A2A] cursor-pointer"
              >
                {t.menuNewBlankProject}
              </button>
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setFileMenuOpen(false);
                  openProjectInputRef.current?.click();
                }}
                className="w-full text-left px-3 py-1.5 text-xs text-[#222222] dark:text-[#DCDCDC] hover:bg-[#E5E5E5] dark:hover:bg-[#2A2A2A] cursor-pointer"
              >
                {t.menuOpenProjectFile}
              </button>
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setFileMenuOpen(false);
                  onOpenTemplateGallery();
                }}
                className="w-full text-left px-3 py-1.5 text-xs text-[#222222] dark:text-[#DCDCDC] hover:bg-[#E5E5E5] dark:hover:bg-[#2A2A2A] cursor-pointer"
              >
                {t.menuChangeTemplate}
              </button>

              <div className="my-1 border-t border-[#DCDCDC] dark:border-[#2A2A2A]" />

              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setFileMenuOpen(false);
                  onSaveProject();
                }}
                className="w-full text-left px-3 py-1.5 text-xs text-[#222222] dark:text-[#DCDCDC] hover:bg-[#E5E5E5] dark:hover:bg-[#2A2A2A] cursor-pointer flex items-center justify-between"
              >
                <span>{t.saveProject}</span>
                <span className="text-[10px] font-mono-tabular text-[#888888]">Ctrl+S</span>
              </button>
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setFileMenuOpen(false);
                  onSaveTemplate();
                }}
                className="w-full text-left px-3 py-1.5 text-xs text-[#222222] dark:text-[#DCDCDC] hover:bg-[#E5E5E5] dark:hover:bg-[#2A2A2A] cursor-pointer"
              >
                {t.saveTemplate}
              </button>
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setFileMenuOpen(false);
                  onOpenExportModal('video');
                }}
                className="w-full text-left px-3 py-1.5 text-xs text-[#222222] dark:text-[#DCDCDC] hover:bg-[#E5E5E5] dark:hover:bg-[#2A2A2A] cursor-pointer flex items-center justify-between"
              >
                <span>{t.menuRenderVideo}</span>
                <span className="text-[10px] font-mono-tabular text-[#888888]">Ctrl+E</span>
              </button>

              <div className="my-1 border-t border-[#DCDCDC] dark:border-[#2A2A2A]" />

              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setFileMenuOpen(false);
                  onOpenSettings();
                }}
                className="w-full text-left px-3 py-1.5 text-xs text-[#222222] dark:text-[#DCDCDC] hover:bg-[#E5E5E5] dark:hover:bg-[#2A2A2A] cursor-pointer flex items-center justify-between"
              >
                <span>{t.menuSettings}...</span>
                <span className="text-[10px] font-mono-tabular text-[#888888]">Ctrl+,</span>
              </button>
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setFileMenuOpen(false);
                  onOpenShortcuts();
                }}
                className="w-full text-left px-3 py-1.5 text-xs text-[#222222] dark:text-[#DCDCDC] hover:bg-[#E5E5E5] dark:hover:bg-[#2A2A2A] cursor-pointer flex items-center justify-between"
              >
                <span>{t.shortcutsModalTitle}</span>
                <span className="text-[10px] font-mono-tabular text-[#888888]">?</span>
              </button>
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setFileMenuOpen(false);
                  onToggleAutomationDrawer();
                }}
                className="w-full text-left px-3 py-1.5 text-xs text-[#222222] dark:text-[#DCDCDC] hover:bg-[#E5E5E5] dark:hover:bg-[#2A2A2A] cursor-pointer flex items-center justify-between"
              >
                <span>{t.auditDrawerTitle}</span>
                <span className="text-[10px] font-mono-tabular text-[#888888]">Ctrl+Shift+A</span>
              </button>
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setFileMenuOpen(false);
                  onOpenSchemaModal();
                }}
                className="w-full text-left px-3 py-1.5 text-xs text-[#222222] dark:text-[#DCDCDC] hover:bg-[#E5E5E5] dark:hover:bg-[#2A2A2A] cursor-pointer flex items-center justify-between"
              >
                <span>{t.agentSchemaBtn}...</span>
                <span className="text-[10px] font-mono-tabular text-[#2F8F83]">MCP</span>
              </button>
            </div>
          )}
        </div>

        <span className="h-3.5 w-px bg-[#CFCFCF] dark:bg-[#2C2C2C] mx-1" aria-hidden="true" />

        <button
          type="button"
          onClick={onUndo}
          disabled={!canUndo}
          aria-label={t.undo}
          title={t.undo}
          className="p-1.5 rounded text-[#444444] dark:text-[#AEAEAE] hover:bg-[#DCDCDC] dark:hover:bg-[#242424] disabled:opacity-40 transition-colors cursor-pointer"
        >
          <Undo2 className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onClick={onRedo}
          disabled={!canRedo}
          aria-label={t.redo}
          title={t.redo}
          className="p-1.5 rounded text-[#444444] dark:text-[#AEAEAE] hover:bg-[#DCDCDC] dark:hover:bg-[#242424] disabled:opacity-40 transition-colors cursor-pointer"
        >
          <Redo2 className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Center: Quiet Editable Project Document Title + Unsaved Indicator */}
      <div className="flex-1 flex items-center justify-center gap-1 min-w-0">
        <label className="sr-only" htmlFor="project-name-input">
          {t.projectTitle}
        </label>
        <input
          id="project-name-input"
          type="text"
          size={Math.max(10, Math.min(30, projectName.length + 1))}
          value={projectName}
          onChange={(e) => onProjectNameChange(e.target.value)}
          className="max-w-[260px] text-center bg-transparent text-xs font-semibold text-[#1A1A1A] dark:text-[#DEDEDE] border border-transparent hover:border-[#CCCCCC] dark:hover:border-[#303030] focus:border-[#E59A3C] focus:bg-white dark:focus:bg-[#1E1E1E] rounded px-2 py-0.5 outline-none truncate transition-colors"
        />
        {hasUnsavedChanges && (
          <span
            data-testid="unsaved-indicator"
            className="text-[10px] font-medium text-[#B96F12] dark:text-[#E59A3C] whitespace-nowrap shrink-0"
          >
            · {t.unsavedChangesLabel}
          </span>
        )}
      </div>

      {/* Right: Panel Collapse Controls + Restrained Primary Export */}
      <div className="flex items-center gap-2 shrink-0">
        <div className="flex items-center gap-0.5">
          <button
            type="button"
            onClick={onToggleLeft}
            aria-label={t.toggleLeftPanel}
            aria-pressed={!leftCollapsed}
            title={t.toggleLeftPanel}
            className={`p-1.5 rounded transition-colors cursor-pointer ${
              !leftCollapsed
                ? 'bg-[#D8D8D8] dark:bg-[#282828] text-[#111111] dark:text-[#F0F0F0]'
                : 'text-[#666666] dark:text-[#787878] hover:text-[#111111] dark:hover:text-[#D5D5D5]'
            }`}
          >
            <PanelLeft className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={onToggleTimeline}
            aria-label={t.toggleTimeline}
            aria-pressed={!timelineCollapsed}
            title={t.toggleTimeline}
            className={`p-1.5 rounded transition-colors cursor-pointer ${
              !timelineCollapsed
                ? 'bg-[#D8D8D8] dark:bg-[#282828] text-[#111111] dark:text-[#F0F0F0]'
                : 'text-[#666666] dark:text-[#787878] hover:text-[#111111] dark:hover:text-[#D5D5D5]'
            }`}
          >
            <PanelBottom className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={onToggleRight}
            aria-label={t.toggleRightPanel}
            aria-pressed={!rightCollapsed && !automationDrawerOpen}
            title={t.toggleRightPanel}
            className={`p-1.5 rounded transition-colors cursor-pointer ${
              !rightCollapsed && !automationDrawerOpen
                ? 'bg-[#D8D8D8] dark:bg-[#282828] text-[#111111] dark:text-[#F0F0F0]'
                : 'text-[#666666] dark:text-[#787878] hover:text-[#111111] dark:hover:text-[#D5D5D5]'
            }`}
          >
            <PanelRight className="w-3.5 h-3.5" />
          </button>

          <span className="h-3.5 w-px bg-[#CFCFCF] dark:bg-[#2C2C2C] mx-0.5" aria-hidden="true" />

          <button
            type="button"
            data-testid="btn-open-shortcuts"
            onClick={onOpenShortcuts}
            aria-label={t.shortcutsModalTitle}
            title={`${t.shortcutsModalTitle} (? / F1)`}
            className="p-1.5 rounded text-[#666666] dark:text-[#787878] hover:bg-[#DCDCDC] dark:hover:bg-[#242424] hover:text-[#111111] dark:hover:text-[#D5D5D5] transition-colors cursor-pointer"
          >
            <Keyboard className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            data-testid="btn-toggle-automation-drawer"
            onClick={onToggleAutomationDrawer}
            aria-label={t.auditDrawerToggle}
            aria-pressed={automationDrawerOpen}
            title={t.auditDrawerToggle}
            className={`relative p-1.5 rounded transition-colors cursor-pointer ${
              automationDrawerOpen
                ? 'bg-[#D8D8D8] dark:bg-[#282828] text-[#B96F12] dark:text-[#E59A3C]'
                : 'text-[#666666] dark:text-[#787878] hover:text-[#111111] dark:hover:text-[#D5D5D5]'
            }`}
          >
            <ShieldCheck className="w-3.5 h-3.5" />
            {(auditErrorCount > 0 || auditWarningCount > 0) && (
              <span
                aria-hidden="true"
                className={`absolute top-0.5 right-0.5 w-1.5 h-1.5 rounded-full ${
                  auditErrorCount > 0 ? 'bg-red-500' : 'bg-[#E59A3C]'
                }`}
              />
            )}
          </button>
        </div>

        <button
          type="button"
          data-testid="btn-open-export"
          onClick={() => onOpenExportModal('video')}
          className="flex items-center gap-1.5 px-3 py-1 rounded text-xs font-semibold bg-[#222222] text-[#F5F5F5] hover:bg-[#333333] dark:bg-[#E59A3C] dark:text-[#111111] dark:hover:bg-[#EDA64B] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Download className="w-3 h-3" />
          <span>{t.exportMenu}</span>
        </button>
      </div>
    </header>
  );
};
