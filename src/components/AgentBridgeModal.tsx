import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  Camera,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Code2,
  Copy,
  Download,
  FileJson,
  Info,
  Play,
  ShieldCheck,
  Terminal,
  Undo2,
  Wrench,
  X,
} from 'lucide-react';
import type {
  AgentCapturedFrame,
  AgentCommand,
  AgentExecutionResult,
  AgentSessionLogEntry,
  Locale,
  ProjectAuditReport,
  ProjectDocument,
  TimelineDigest,
} from '../types/editor';
import type { Translations } from '../data/i18n';
import {
  buildAuditMarkersRecipe,
  buildBRollAtMarkersRecipe,
  buildStage2PackagingRecipe,
  getAgentToolManifest,
  parseAgentCommandsJson,
} from '../engine/agentEngine';
import { getProjectJsonSchema } from '../engine/agentSchemaEngine';
import { roundPrecision } from '../engine/timecode';

function copyTextFallback(text: string, onSuccess: () => void) {
  if (navigator.clipboard?.writeText) {
    navigator.clipboard
      .writeText(text)
      .then(onSuccess)
      .catch(() => {
        const ta = document.createElement('textarea');
        ta.value = text;
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        document.body.removeChild(ta);
        onSuccess();
      });
    return;
  }
  const ta = document.createElement('textarea');
  ta.value = text;
  document.body.appendChild(ta);
  ta.select();
  document.execCommand('copy');
  document.body.removeChild(ta);
  onSuccess();
}

// ──────────────────────────────────────────────────────────────────────────────
// 1. Non-Blocking Docked Right Panel: Audit & Otomasi
// ──────────────────────────────────────────────────────────────────────────────

export interface AuditAutomationDrawerProps {
  onClose: () => void;
  onOpenSchemaModal: () => void;
  locale: Locale;
  t: Translations;
  project: ProjectDocument;
  linkedProjectsMap: ReadonlyMap<string, ProjectDocument>;
  digest: TimelineDigest;
  auditReport: ProjectAuditReport;
  canUndo: boolean;
  onDryRunCommands: (commands: AgentCommand[]) => Omit<AgentExecutionResult, 'nextProject'>;
  onDispatchCommands: (commands: AgentCommand[]) => Omit<AgentExecutionResult, 'nextProject'>;
  onAutoFixAll: () => Omit<AgentExecutionResult, 'nextProject'>;
  onRunSingleFix: (command: AgentCommand) => Omit<AgentExecutionResult, 'nextProject'>;
  onUndo: () => void;
  onCaptureContactSheet: (times: number[]) => AgentCapturedFrame[];
  onSeek: (time: number) => void;
  onCopySuccess: () => void;
}

type DrawerTab = 'audit' | 'runner' | 'digest';

export const AuditAutomationDrawer: React.FC<AuditAutomationDrawerProps> = ({
  onClose,
  onOpenSchemaModal,
  locale,
  t,
  project,
  linkedProjectsMap,
  digest,
  auditReport,
  canUndo,
  onDryRunCommands,
  onDispatchCommands,
  onAutoFixAll,
  onRunSingleFix,
  onUndo,
  onCaptureContactSheet,
  onSeek,
  onCopySuccess,
}) => {
  const [activeTab, setActiveTab] = useState<DrawerTab>('audit');
  const [commandJson, setCommandJson] = useState<string>(() =>
    JSON.stringify(buildBRollAtMarkersRecipe(project), null, 2)
  );
  const [parseError, setParseError] = useState<string | null>(null);
  const [lastResult, setLastResult] = useState<Omit<AgentExecutionResult, 'nextProject'> | null>(
    null
  );
  const [capturedFrames, setCapturedFrames] = useState<AgentCapturedFrame[]>([]);
  const [expandedInfoGroups, setExpandedInfoGroups] = useState<Record<string, boolean>>({});

  const digestJson = useMemo(() => JSON.stringify(digest, null, 2), [digest]);
  const totalAuditCount = auditReport.issues.length;

  const { priorityIssues, infoGroups } = useMemo(() => {
    const priority: typeof auditReport.issues = [];
    const groupedMap = new Map<string, typeof auditReport.issues>();
    for (const issue of auditReport.issues) {
      if (issue.severity === 'error' || issue.severity === 'warning') {
        priority.push(issue);
      } else {
        const list = groupedMap.get(issue.code) ?? [];
        list.push(issue);
        groupedMap.set(issue.code, list);
      }
    }
    return {
      priorityIssues: priority,
      infoGroups: Array.from(groupedMap.entries()).map(([code, items]) => ({ code, items })),
    };
  }, [auditReport.issues]);

  const loadRecipe = (commands: AgentCommand[]) => {
    setCommandJson(JSON.stringify(commands, null, 2));
    setParseError(null);
    setLastResult(null);
  };

  const runBatch = (dryRun: boolean) => {
    const parsed = parseAgentCommandsJson(commandJson);
    if (!parsed.ok) {
      setParseError(parsed.error);
      setLastResult(null);
      return;
    }
    setParseError(null);
    const res = dryRun ? onDryRunCommands(parsed.commands) : onDispatchCommands(parsed.commands);
    setLastResult(res);
  };

  const handleCaptureSheet = () => {
    const dur = Math.max(1, digest.project.contentDuration);
    const markerTimes = digest.markers.slice(0, 2).map((m) => m.time);
    const baseTimes = [
      0.5,
      roundPrecision(dur * 0.35, 2),
      roundPrecision(dur * 0.7, 2),
      roundPrecision(Math.max(0.5, dur - 0.5), 2),
    ];
    const uniqueTimes = Array.from(new Set([...baseTimes, ...markerTimes]))
      .sort((a, b) => a - b)
      .slice(0, 6);
    const frames = onCaptureContactSheet(uniqueTimes);
    setCapturedFrames(frames);
  };

  return (
    <aside
      aria-label={t.auditDrawerTitle}
      data-testid="audit-automation-drawer"
      className="w-[368px] xl:w-[400px] shrink-0 h-full flex flex-col border-l border-[#D4D4D4] dark:border-[#242424] bg-[#F4F4F4] dark:bg-[#171717] overflow-hidden select-none"
    >
      {/* Docked Panel Header */}
      <div className="h-9 shrink-0 px-3 flex items-center justify-between gap-2 border-b border-[#DCDCDC] dark:border-[#242424] bg-[#EBEBEB] dark:bg-[#151515]">
        <div className="flex items-center gap-1.5 min-w-0">
          <ShieldCheck className="w-3.5 h-3.5 text-[#B96F12] dark:text-[#E59A3C] shrink-0" />
          <h2 className="text-xs font-semibold text-[#161616] dark:text-[#EBEBEB] truncate">
            {t.auditDrawerTitle}
          </h2>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            data-testid="btn-open-schema-modal"
            onClick={onOpenSchemaModal}
            title={t.agentSchemaModalTitle}
            className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-medium border border-[#CCCCCC] dark:border-[#2E2E2E] bg-white dark:bg-[#1D1D1D] text-[#444444] dark:text-[#B8B8B8] hover:border-[#E59A3C] hover:text-[#111111] dark:hover:text-[#F0F0F0] cursor-pointer"
          >
            <Code2 className="w-3 h-3 text-[#2F8F83]" />
            <span>{t.agentSchemaBtn}</span>
          </button>
          <button
            type="button"
            data-testid="btn-close-automation-drawer"
            onClick={onClose}
            aria-label={t.close}
            className="p-1 rounded text-[#666666] dark:text-[#8E8E8E] hover:text-[#111111] dark:hover:text-[#F0F0F0] cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Compact 3-Tab Strip */}
      <div
        role="tablist"
        className="shrink-0 px-2 pt-1 flex items-center gap-1 border-b border-[#DCDCDC] dark:border-[#242424] bg-[#EFEFEF] dark:bg-[#161616]"
      >
        {(
          [
            {
              id: 'audit',
              label: locale === 'id' ? 'Audit' : 'Audit',
              icon: ShieldCheck,
              count: totalAuditCount,
            },
            {
              id: 'runner',
              label: locale === 'id' ? 'Otomasi' : 'Automate',
              icon: Terminal,
              count: 0,
            },
            {
              id: 'digest',
              label: locale === 'id' ? 'Digest & Frame' : 'Digest & Frames',
              icon: FileJson,
              count: 0,
            },
          ] as const
        ).map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              data-testid={`agent-tab-${tab.id}`}
              onClick={() => setActiveTab(tab.id)}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-[11px] font-medium border-b-2 transition-colors cursor-pointer ${
                active
                  ? 'border-[#E59A3C] text-[#111111] dark:text-[#F0F0F0]'
                  : 'border-transparent text-[#666666] dark:text-[#8C8C8C] hover:text-[#222222] dark:hover:text-[#D0D0D0]'
              }`}
            >
              <Icon className="w-3 h-3" />
              <span>{tab.label}</span>
              {tab.id === 'audit' && tab.count > 0 && (
                <span
                  className={`px-1 py-px rounded-xs font-mono-tabular text-[9px] font-semibold ${
                    auditReport.errorCount > 0
                      ? 'bg-red-500/20 text-red-400'
                      : auditReport.warningCount > 0
                      ? 'bg-[#E59A3C]/20 text-[#E59A3C]'
                      : 'bg-[#2F8F83]/20 text-[#2F8F83]'
                  }`}
                >
                  {tab.count}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* Scrollable Body */}
      <div className="flex-1 min-h-0 overflow-y-auto p-3 space-y-3 select-text">
        {activeTab === 'audit' && (
          <div className="space-y-3">
            {/* Compact Audit Counters */}
            <div className="flex items-center justify-between gap-2 text-[10.5px] font-mono-tabular px-2.5 py-1.5 rounded border border-[#DCDCDC] dark:border-[#262626] bg-white dark:bg-[#131313]">
              <span
                className={
                  auditReport.errorCount > 0 ? 'text-red-400 font-semibold' : 'text-[#2F8F83]'
                }
              >
                Err: {auditReport.errorCount}
              </span>
              <span
                className={
                  auditReport.warningCount > 0 ? 'text-[#E59A3C] font-semibold' : 'text-[#2F8F83]'
                }
              >
                Warn: {auditReport.warningCount}
              </span>
              <span className="text-[#666666] dark:text-[#9A9A9A]">Info: {auditReport.infoCount}</span>
              <span className="text-[#666666] dark:text-[#9A9A9A]">
                Fix: {auditReport.fixableCount}
              </span>
            </div>

            {/* Primary Auto-Fix Action Row */}
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                data-testid="btn-agent-autofix-all"
                disabled={auditReport.fixableCount === 0}
                onClick={() => onAutoFixAll()}
                className="flex-1 inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded text-[11px] font-semibold bg-[#222222] text-white dark:bg-[#E59A3C] dark:text-[#111111] hover:opacity-90 disabled:opacity-35 cursor-pointer"
              >
                <Wrench className="w-3.5 h-3.5" />
                <span>{t.agentAutoFixAllBtn}</span>
              </button>
              <button
                type="button"
                data-testid="btn-agent-undo"
                disabled={!canUndo}
                onClick={onUndo}
                title={t.undo}
                className="inline-flex items-center gap-1 px-2 py-1.5 rounded text-[11px] font-medium border border-[#CCCCCC] dark:border-[#303030] text-[#444444] dark:text-[#B8B8B8] hover:border-[#E59A3C] disabled:opacity-35 cursor-pointer"
              >
                <Undo2 className="w-3.5 h-3.5" />
              </button>
            </div>

            {/* Issues List or Clean State */}
            {auditReport.issues.length === 0 ? (
              <div
                data-testid="agent-audit-clean"
                className="rounded border border-[#2F8F83]/40 bg-[#2F8F83]/10 px-3 py-4 flex items-start gap-2.5 text-[11px] text-[#1E6B62] dark:text-[#7CE0D3]"
              >
                <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-[#2F8F83]" />
                <span className="leading-relaxed">{t.agentAuditClean}</span>
              </div>
            ) : (
              <div data-testid="agent-audit-list" className="space-y-2">
                {priorityIssues.map((issue) => {
                  const isError = issue.severity === 'error';
                  return (
                    <div
                      key={issue.id}
                      className={`rounded border px-2.5 py-2 space-y-1.5 ${
                        isError
                          ? 'border-red-500/35 bg-red-500/5'
                          : 'border-[#E59A3C]/35 bg-[#E59A3C]/5'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-1.5 min-w-0">
                          {isError ? (
                            <AlertCircle className="w-3.5 h-3.5 text-red-400 shrink-0" />
                          ) : (
                            <AlertTriangle className="w-3.5 h-3.5 text-[#E59A3C] shrink-0" />
                          )}
                          <span
                            className={`text-[10px] font-mono-tabular font-semibold truncate ${
                              isError ? 'text-red-400' : 'text-[#E59A3C]'
                            }`}
                          >
                            {issue.code}
                          </span>
                        </div>

                        {issue.fixCommand && (
                          <button
                            type="button"
                            data-testid={`btn-fix-issue-${issue.id}`}
                            onClick={() => onRunSingleFix(issue.fixCommand!)}
                            className="shrink-0 inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-semibold border border-[#CCCCCC] dark:border-[#343434] bg-[#F7F7F7] dark:bg-[#1E1E1E] text-[#222222] dark:text-[#E59A3C] hover:border-[#E59A3C] cursor-pointer"
                          >
                            <Wrench className="w-2.5 h-2.5" />
                            <span>{t.agentFixOneBtn}</span>
                          </button>
                        )}
                      </div>

                      <p className="text-[11px] leading-snug text-[#222222] dark:text-[#DCDCDC]">
                        {locale === 'id' ? issue.messageId : issue.messageEn}
                      </p>
                    </div>
                  );
                })}

                {infoGroups.map((group) => {
                  if (group.items.length === 1) {
                    const issue = group.items[0];
                    return (
                      <div
                        key={issue.id}
                        className="rounded border px-2.5 py-2 space-y-1.5 border-[#D4D4D4] dark:border-[#282828] bg-white dark:bg-[#141414]"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex items-center gap-1.5 min-w-0">
                            <Info className="w-3.5 h-3.5 text-[#2F8F83] shrink-0" />
                            <span className="text-[10px] font-mono-tabular font-semibold truncate text-[#2F8F83]">
                              {issue.code}
                            </span>
                          </div>
                          {issue.fixCommand && (
                            <button
                              type="button"
                              data-testid={`btn-fix-issue-${issue.id}`}
                              onClick={() => onRunSingleFix(issue.fixCommand!)}
                              className="shrink-0 inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-semibold border border-[#CCCCCC] dark:border-[#343434] bg-[#F7F7F7] dark:bg-[#1E1E1E] text-[#222222] dark:text-[#E59A3C] hover:border-[#E59A3C] cursor-pointer"
                            >
                              <Wrench className="w-2.5 h-2.5" />
                              <span>{t.agentFixOneBtn}</span>
                            </button>
                          )}
                        </div>
                        <p className="text-[11px] leading-snug text-[#222222] dark:text-[#DCDCDC]">
                          {locale === 'id' ? issue.messageId : issue.messageEn}
                        </p>
                      </div>
                    );
                  }

                  const isExpanded = Boolean(expandedInfoGroups[group.code]);
                  const batchFixCommands = group.items
                    .map((item) => item.fixCommand)
                    .filter((cmd): cmd is AgentCommand => Boolean(cmd));

                  return (
                    <div
                      key={group.code}
                      data-testid={`audit-info-group-${group.code}`}
                      className="rounded border border-[#D4D4D4] dark:border-[#282828] bg-white dark:bg-[#141414] overflow-hidden"
                    >
                      <div className="px-2.5 py-2 space-y-1.5">
                        <div className="flex items-start justify-between gap-2">
                          <button
                            type="button"
                            onClick={() =>
                              setExpandedInfoGroups((prev) => ({
                                ...prev,
                                [group.code]: !prev[group.code],
                              }))
                            }
                            aria-expanded={isExpanded}
                            className="flex items-center gap-1.5 min-w-0 text-left cursor-pointer group/info"
                          >
                            {isExpanded ? (
                              <ChevronDown className="w-3.5 h-3.5 text-[#2F8F83] shrink-0" />
                            ) : (
                              <ChevronRight className="w-3.5 h-3.5 text-[#2F8F83] shrink-0" />
                            )}
                            <Info className="w-3.5 h-3.5 text-[#2F8F83] shrink-0" />
                            <span className="text-[10px] font-mono-tabular font-semibold truncate text-[#2F8F83] group-hover/info:underline">
                              {group.code}
                            </span>
                            <span className="px-1.5 py-px rounded-xs text-[9px] font-mono-tabular font-semibold bg-[#2F8F83]/15 text-[#1F7067] dark:text-[#66CFC2] shrink-0">
                              {group.items.length}
                            </span>
                          </button>

                          {batchFixCommands.length > 0 && (
                            <button
                              type="button"
                              data-testid={`btn-fix-group-${group.code}`}
                              onClick={() => onDispatchCommands(batchFixCommands)}
                              className="shrink-0 inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-semibold border border-[#CCCCCC] dark:border-[#343434] bg-[#F7F7F7] dark:bg-[#1E1E1E] text-[#222222] dark:text-[#E59A3C] hover:border-[#E59A3C] cursor-pointer"
                            >
                              <Wrench className="w-2.5 h-2.5" />
                              <span>
                                {locale === 'id'
                                  ? `Perbaiki (${batchFixCommands.length})`
                                  : `Fix (${batchFixCommands.length})`}
                              </span>
                            </button>
                          )}
                        </div>

                        <p className="text-[11px] leading-snug text-[#444444] dark:text-[#BDBDBD] pl-5">
                          {locale === 'id'
                            ? `${group.items.length} item ditemukan. Klik untuk melihat detail atau perbaiki sekaligus.`
                            : `${group.items.length} items detected. Expand to inspect individually or fix all at once.`}
                        </p>
                      </div>

                      {isExpanded && (
                        <div className="border-t border-[#E6E6E6] dark:border-[#222222] bg-[#F9F9F9] dark:bg-[#101010] divide-y divide-[#EAEAEA] dark:divide-[#1F1F1F]">
                          {group.items.map((issue) => (
                            <div
                              key={issue.id}
                              className="px-2.5 py-1.5 flex items-start justify-between gap-2"
                            >
                              <p className="text-[10.5px] leading-snug text-[#333333] dark:text-[#CCCCCC]">
                                {locale === 'id' ? issue.messageId : issue.messageEn}
                              </p>
                              {issue.fixCommand && (
                                <button
                                  type="button"
                                  data-testid={`btn-fix-issue-${issue.id}`}
                                  onClick={() => onRunSingleFix(issue.fixCommand!)}
                                  className="shrink-0 inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[9.5px] font-semibold border border-[#CCCCCC] dark:border-[#303030] bg-white dark:bg-[#1A1A1A] text-[#222222] dark:text-[#E59A3C] hover:border-[#E59A3C] cursor-pointer"
                                >
                                  <Wrench className="w-2.5 h-2.5" />
                                  <span>{t.agentFixOneBtn}</span>
                                </button>
                              )}
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {activeTab === 'runner' && (
          <div className="space-y-2.5">
            <div className="space-y-1.5">
              <div className="text-[10.5px] font-semibold text-[#444444] dark:text-[#C5C5C5]">
                {t.agentRecipesLabel}
              </div>
              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  data-testid="btn-recipe-broll-markers"
                  onClick={() => loadRecipe(buildBRollAtMarkersRecipe(project))}
                  className="px-2 py-1 rounded-xs text-[10px] font-medium border border-[#CCCCCC] dark:border-[#303030] bg-white dark:bg-[#141414] text-[#222222] dark:text-[#DCDCDC] hover:border-[#E59A3C] cursor-pointer"
                >
                  {locale === 'id' ? 'Auto B-Roll di Marker' : 'Auto B-Roll at Markers'}
                </button>
                <button
                  type="button"
                  data-testid="btn-recipe-stage2"
                  onClick={() =>
                    loadRecipe(buildStage2PackagingRecipe(project, linkedProjectsMap))
                  }
                  className="px-2 py-1 rounded-xs text-[10px] font-medium border border-[#CCCCCC] dark:border-[#303030] bg-white dark:bg-[#141414] text-[#222222] dark:text-[#DCDCDC] hover:border-[#E59A3C] cursor-pointer"
                >
                  {locale === 'id' ? 'Kemas Tahap 1 → 2' : 'Stage 1 → 2 Package'}
                </button>
                <button
                  type="button"
                  data-testid="btn-recipe-audit"
                  onClick={() => loadRecipe(buildAuditMarkersRecipe(project))}
                  className="px-2 py-1 rounded-xs text-[10px] font-medium border border-[#CCCCCC] dark:border-[#303030] bg-white dark:bg-[#141414] text-[#222222] dark:text-[#DCDCDC] hover:border-[#E59A3C] cursor-pointer"
                >
                  {locale === 'id' ? 'Marker Audit & I/O' : 'Audit Markers & I/O'}
                </button>
              </div>
            </div>

            <textarea
              data-testid="agent-command-textarea"
              value={commandJson}
              onChange={(e) => setCommandJson(e.target.value)}
              spellCheck={false}
              rows={10}
              className="w-full rounded border border-[#CCCCCC] dark:border-[#2E2E2E] bg-white dark:bg-[#111111] p-2.5 font-mono-tabular text-[10.5px] leading-relaxed text-[#1A1A1A] dark:text-[#D8E2F2] outline-none focus:border-[#E59A3C] resize-y"
            />

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                data-testid="btn-agent-dryrun"
                onClick={() => runBatch(true)}
                className="flex-1 inline-flex items-center justify-center gap-1 px-2 py-1.5 rounded text-[11px] font-medium border border-[#CCCCCC] dark:border-[#343434] bg-white dark:bg-[#1F1F1F] text-[#222222] dark:text-[#E0E0E0] hover:border-[#E59A3C] cursor-pointer"
              >
                <ShieldCheck className="w-3.5 h-3.5 text-[#2F8F83]" />
                <span>{t.agentDryRunBtn}</span>
              </button>
              <button
                type="button"
                data-testid="btn-agent-apply"
                onClick={() => runBatch(false)}
                className="flex-1 inline-flex items-center justify-center gap-1 px-2 py-1.5 rounded text-[11px] font-semibold bg-[#222222] text-white dark:bg-[#E59A3C] dark:text-[#111111] hover:opacity-90 cursor-pointer"
              >
                <Play className="w-3.5 h-3.5" />
                <span>{t.agentApplyBtn}</span>
              </button>
              <button
                type="button"
                data-testid="btn-agent-undo"
                disabled={!canUndo}
                onClick={onUndo}
                title={t.undo}
                className="inline-flex items-center justify-center p-1.5 rounded border border-[#CCCCCC] dark:border-[#303030] text-[#444444] dark:text-[#B8B8B8] hover:border-[#E59A3C] disabled:opacity-35 cursor-pointer"
              >
                <Undo2 className="w-3.5 h-3.5" />
              </button>
            </div>

            {/* Inline Diff / Validation Summary */}
            <div
              data-testid="agent-result-panel"
              className="rounded border border-[#CCCCCC] dark:border-[#2A2A2A] bg-white dark:bg-[#131313] p-2.5 space-y-2 text-[10.5px]"
            >
              {parseError ? (
                <div className="flex items-start gap-2 text-red-400">
                  <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                  <div className="font-mono-tabular break-all">{parseError}</div>
                </div>
              ) : !lastResult ? (
                <p className="text-[#666666] dark:text-[#8A8A8A] leading-relaxed">
                  {locale === 'id'
                    ? 'Panel ini tidak menghalangi monitor. Klik "Uji (Dry-Run)" atau "Terapkan (1× Undo)" untuk langsung melihat perubahan di Preview & Timeline.'
                    : 'This panel stays non-blocking. Click Validate or Apply to watch changes live in the Preview Monitor and Timeline.'}
                </p>
              ) : (
                <>
                  <div
                    className={`flex items-center gap-1.5 pb-1.5 border-b border-[#E4E4E4] dark:border-[#242424] font-semibold ${
                      lastResult.ok ? 'text-[#2F8F83]' : 'text-red-400'
                    }`}
                  >
                    {lastResult.ok ? (
                      <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                    ) : (
                      <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                    )}
                    <span className="truncate">
                      {lastResult.ok
                        ? lastResult.dryRun
                          ? `${t.agentValidationOk} (${lastResult.appliedCount})`
                          : `${t.agentAppliedToast} (${lastResult.appliedCount})`
                        : t.agentValidationError}
                    </span>
                  </div>

                  {lastResult.issues.length > 0 ? (
                    <ul className="space-y-1">
                      {lastResult.issues.map((iss, idx) => (
                        <li
                          key={idx}
                          className="rounded-xs bg-red-500/10 border border-red-500/30 px-2 py-1 text-[10px] text-red-400 font-mono-tabular"
                        >
                          #{iss.commandIndex} [{iss.commandType}] {iss.code}: {iss.message}
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between font-mono-tabular text-[10px] px-2 py-1 rounded-xs bg-[#F3F3F3] dark:bg-[#1A1A1A] text-[#555555] dark:text-[#B0B0B0]">
                        <span>{locale === 'id' ? 'Durasi' : 'Duration'}</span>
                        <span>
                          {lastResult.diff.durationBefore.toFixed(1)}s →{' '}
                          <strong className="text-[#E59A3C]">
                            {lastResult.diff.durationAfter.toFixed(1)}s
                          </strong>
                        </span>
                      </div>

                      {lastResult.diff.addedClips.map((c) => (
                        <div
                          key={c.id}
                          className="flex items-center justify-between gap-2 px-2 py-1 rounded-xs bg-[#2F8F83]/10 text-[10px]"
                        >
                          <span className="truncate text-[#1D1D1D] dark:text-[#E5E5E5]">
                            + {c.name}
                          </span>
                          <span className="font-mono-tabular text-[#666666] dark:text-[#A0A0A0] shrink-0">
                            @{c.startTime.toFixed(1)}s
                          </span>
                        </div>
                      ))}

                      {lastResult.diff.updatedClips.length > 0 && (
                        <div className="px-2 py-1 rounded-xs bg-[#E59A3C]/10 text-[10px] text-[#E59A3C]">
                          ~{lastResult.diff.updatedClips.length}{' '}
                          {locale === 'id' ? 'klip diperbarui' : 'clips updated'}
                        </div>
                      )}

                      {lastResult.diff.addedMarkers.map((m) => (
                        <div
                          key={m.id}
                          className="flex items-center justify-between gap-2 px-2 py-1 rounded-xs bg-[#4B6AA8]/15 text-[10px]"
                        >
                          <span className="truncate text-[#1D1D1D] dark:text-[#DCE6FF]">
                            # {m.label}
                          </span>
                          <span className="font-mono-tabular text-[#9CB3E0] shrink-0">
                            {m.time.toFixed(1)}s
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </>
              )}
            </div>
          </div>
        )}

        {activeTab === 'digest' && (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 text-[10.5px] font-mono-tabular px-2.5 py-1.5 rounded border border-[#DCDCDC] dark:border-[#262626] bg-white dark:bg-[#131313]">
              <span className="text-[#333333] dark:text-[#CCCCCC]">
                {digest.clips.length} {locale === 'id' ? 'klip' : 'clips'} · {digest.markers.length}{' '}
                mkr · {digest.project.contentDuration.toFixed(1)}s
              </span>
              <span
                className={
                  digest.diagnostics.videoGaps.length > 0 ? 'text-[#E59A3C]' : 'text-[#2F8F83]'
                }
              >
                V1 Gap: {digest.diagnostics.videoGaps.length}
              </span>
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                data-testid="btn-agent-capture-sheet"
                onClick={handleCaptureSheet}
                className="flex-1 inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded text-[11px] font-medium border border-[#CCCCCC] dark:border-[#323232] bg-white dark:bg-[#1E1E1E] text-[#222222] dark:text-[#E0E0E0] hover:border-[#E59A3C] cursor-pointer"
              >
                <Camera className="w-3.5 h-3.5 text-[#E59A3C]" />
                <span>{t.agentCaptureSheetBtn}</span>
              </button>
              <button
                type="button"
                data-testid="btn-copy-digest"
                onClick={() => copyTextFallback(digestJson, onCopySuccess)}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded text-[11px] font-medium bg-[#222222] text-white dark:bg-[#2A2A2A] dark:text-[#E59A3C] hover:opacity-90 cursor-pointer"
              >
                <Copy className="w-3 h-3" />
                <span>{t.agentCopyJsonBtn}</span>
              </button>
            </div>

            {capturedFrames.length > 0 && (
              <div data-testid="agent-contact-sheet" className="grid grid-cols-2 gap-2">
                {capturedFrames.map((frame) => (
                  <button
                    key={frame.time}
                    type="button"
                    onClick={() => onSeek(frame.time)}
                    className="text-left rounded border border-[#CCCCCC] dark:border-[#2C2C2C] bg-black overflow-hidden hover:border-[#E59A3C] cursor-pointer"
                  >
                    <img
                      src={frame.dataUrl}
                      alt={`Frame at ${frame.time}s`}
                      className="w-full aspect-video object-cover block"
                    />
                    <div className="px-1.5 py-0.5 bg-[#151515] flex items-center justify-between text-[9.5px] font-mono-tabular text-[#CCCCCC]">
                      <span>t={frame.time.toFixed(1)}s</span>
                      <span className="text-[#888888]">{frame.width}w</span>
                    </div>
                  </button>
                ))}
              </div>
            )}

            <pre
              data-testid="agent-digest-json"
              className="max-h-72 overflow-auto rounded border border-[#CCCCCC] dark:border-[#282828] bg-white dark:bg-[#111111] p-2.5 font-mono-tabular text-[10px] leading-relaxed text-[#222222] dark:text-[#CFE0F5]"
            >
              {digestJson}
            </pre>
          </div>
        )}
      </div>
    </aside>
  );
};

// ──────────────────────────────────────────────────────────────────────────────
// 2. Secondary Technical Modal: MCP Manifest, JSON Schema .rcproj & Session Log
// ──────────────────────────────────────────────────────────────────────────────

export interface AgentSchemaModalProps {
  open: boolean;
  onClose: () => void;
  t: Translations;
  sessionLog: AgentSessionLogEntry[];
  onDownloadSchema: () => void;
  onCopySuccess: () => void;
}

type SchemaMode = 'manifest' | 'rcproj';

export const AgentSchemaModal: React.FC<AgentSchemaModalProps> = ({
  open,
  onClose,
  t,
  sessionLog,
  onDownloadSchema,
  onCopySuccess,
}) => {
  const [schemaMode, setSchemaMode] = useState<SchemaMode>('manifest');
  const manifestJson = useMemo(() => JSON.stringify(getAgentToolManifest(), null, 2), []);
  const projectSchemaJson = useMemo(() => JSON.stringify(getProjectJsonSchema(), null, 2), []);

  if (!open) return null;

  const activeSchemaText = schemaMode === 'manifest' ? manifestJson : projectSchemaJson;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={t.agentSchemaModalTitle}
      data-testid="agent-schema-modal"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-4xl max-h-[84vh] rounded border border-[#CCCCCC] dark:border-[#2E2E2E] bg-[#F7F7F7] dark:bg-[#191919] shadow-2xl overflow-hidden flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="h-10 shrink-0 px-4 flex items-center justify-between border-b border-[#DCDCDC] dark:border-[#282828] bg-[#EFEFEF] dark:bg-[#151515]">
          <div className="flex items-center gap-2 min-w-0">
            <Code2 className="w-3.5 h-3.5 text-[#2F8F83] shrink-0" />
            <h2 className="text-xs font-semibold text-[#161616] dark:text-[#EBEBEB] truncate">
              {t.agentSchemaModalTitle}
            </h2>
          </div>
          <div className="flex items-center gap-3 shrink-0">
            <span className="hidden sm:inline text-[10px] font-mono-tabular text-[#2F8F83] font-semibold">
              v1.1.0
            </span>
            <button
              type="button"
              data-testid="btn-close-schema-modal"
              onClick={onClose}
              aria-label={t.close}
              className="p-1 rounded text-[#666666] dark:text-[#999999] hover:text-[#111111] dark:hover:text-[#F0F0F0] cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-[#DCDCDC] dark:border-[#262626]">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                data-testid="agent-schema-mode-manifest"
                onClick={() => setSchemaMode('manifest')}
                className={`px-2.5 py-1 rounded text-[11px] font-medium border cursor-pointer ${
                  schemaMode === 'manifest'
                    ? 'border-[#E59A3C] bg-[#E59A3C]/15 text-[#111111] dark:text-[#F0F0F0]'
                    : 'border-[#CCCCCC] dark:border-[#303030] bg-white dark:bg-[#141414] text-[#666666] dark:text-[#9E9E9E]'
                }`}
              >
                {t.agentSchemaTabManifest}
              </button>
              <button
                type="button"
                data-testid="agent-schema-mode-rcproj"
                onClick={() => setSchemaMode('rcproj')}
                className={`px-2.5 py-1 rounded text-[11px] font-medium border cursor-pointer ${
                  schemaMode === 'rcproj'
                    ? 'border-[#E59A3C] bg-[#E59A3C]/15 text-[#111111] dark:text-[#F0F0F0]'
                    : 'border-[#CCCCCC] dark:border-[#303030] bg-white dark:bg-[#141414] text-[#666666] dark:text-[#9E9E9E]'
                }`}
              >
                {t.agentSchemaTabRcproj}
              </button>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                data-testid="btn-download-schema"
                onClick={onDownloadSchema}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded text-[11px] font-medium border border-[#CCCCCC] dark:border-[#323232] bg-white dark:bg-[#1E1E1E] text-[#222222] dark:text-[#E0E0E0] hover:border-[#E59A3C] cursor-pointer"
              >
                <Download className="w-3 h-3 text-[#E59A3C]" />
                <span>{t.agentDownloadSchemaBtn}</span>
              </button>
              <button
                type="button"
                data-testid="btn-copy-manifest"
                onClick={() => copyTextFallback(activeSchemaText, onCopySuccess)}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded text-[11px] font-medium bg-[#222222] text-white dark:bg-[#2A2A2A] dark:text-[#E59A3C] hover:opacity-90 cursor-pointer"
              >
                <Copy className="w-3 h-3" />
                <span>{t.agentCopyJsonBtn}</span>
              </button>
            </div>
          </div>

          <div className="text-[10.5px] font-mono-tabular text-[#555555] dark:text-[#9AA6B8]">
            {t.agentTransportStatus}
          </div>

          <pre
            data-testid="agent-manifest-json"
            className="max-h-72 overflow-auto rounded border border-[#CCCCCC] dark:border-[#2C2C2C] bg-white dark:bg-[#111111] p-3 font-mono-tabular text-[10.5px] leading-relaxed text-[#222222] dark:text-[#CFE0F5]"
          >
            {activeSchemaText}
          </pre>

          <div className="space-y-1.5 pt-2 border-t border-[#DCDCDC] dark:border-[#262626]">
            <div className="text-[11px] font-semibold text-[#333333] dark:text-[#CFCFCF]">
              {t.agentSessionLogTitle}
            </div>
            <div
              data-testid="agent-session-log"
              className="rounded border border-[#CCCCCC] dark:border-[#2C2C2C] bg-white dark:bg-[#141414] divide-y divide-[#EAEAEA] dark:divide-[#242424] max-h-40 overflow-y-auto"
            >
              {sessionLog.length === 0 ? (
                <div className="px-3 py-2.5 text-[10.5px] text-[#666666] dark:text-[#8A8A8A]">
                  {t.agentSessionLogEmpty}
                </div>
              ) : (
                sessionLog.map((entry) => (
                  <div
                    key={entry.id}
                    className="px-3 py-1.5 flex items-center justify-between gap-2 text-[10px] font-mono-tabular"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className={
                          entry.ok ? 'text-[#2F8F83] font-semibold' : 'text-red-400 font-semibold'
                        }
                      >
                        {entry.ok ? 'OK' : 'ERR'}
                      </span>
                      <span className="text-[#888888]">[{entry.source}]</span>
                      <span className="truncate text-[#222222] dark:text-[#E0E0E0]">
                        {entry.summary}
                      </span>
                    </div>
                    <span className="text-[#777777] shrink-0">
                      {entry.commandCount} cmd · {entry.timestamp.slice(11, 19)}
                    </span>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
