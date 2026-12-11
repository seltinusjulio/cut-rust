import type { AgentCommand, RustCutAgentBridge } from '../types/editor';

export const AGENT_POSTMESSAGE_CHANNEL = 'rustcut-agent-v1' as const;

export interface AgentRpcRequest {
  channel: typeof AGENT_POSTMESSAGE_CHANNEL;
  requestId: string;
  method:
    | 'getManifest'
    | 'getProjectSchema'
    | 'getDigest'
    | 'auditProject'
    | 'listLibraryProjects'
    | 'dryRun'
    | 'dispatch'
    | 'autoFixAll'
    | 'getSessionLog'
    | 'undo'
    | 'redo'
    | 'seek'
    | 'captureFrame'
    | 'captureContactSheet';
  params?: Record<string, unknown>;
}

export interface AgentRpcResponse {
  channel: typeof AGENT_POSTMESSAGE_CHANNEL;
  requestId: string;
  ok: boolean;
  result?: unknown;
  error?: string;
}

/**
 * Attach a strict, allowlisted `window.postMessage` RPC bridge on channel `rustcut-agent-v1`
 * so parent iframes, desktop wrapper shells, or browser extensions can drive RustCut deterministically.
 */
export function attachAgentPostMessageBridge(
  getBridge: () => RustCutAgentBridge,
  onDispatchFromPostMessage?: (commands: AgentCommand[]) => ReturnType<RustCutAgentBridge['dispatch']>
): () => void {
  const handleMessage = (event: MessageEvent) => {
    const payload = event.data as Partial<AgentRpcRequest> | null | undefined;
    if (!payload || typeof payload !== 'object') return;
    if (payload.channel !== AGENT_POSTMESSAGE_CHANNEL) return;
    if (typeof payload.method !== 'string' || typeof payload.requestId !== 'string') return;

    const reply = (response: AgentRpcResponse) => {
      try {
        const target = event.source as Window | null;
        if (target && typeof target.postMessage === 'function') {
          target.postMessage(response, '*');
        }
      } catch {
        // Ignore cross-origin reply errors in restricted sandboxes
      }
    };

    try {
      const bridge = getBridge();
      const params = (payload.params ?? {}) as Record<string, unknown>;
      let result: unknown;

      switch (payload.method) {
        case 'getManifest':
          result = bridge.getManifest();
          break;
        case 'getProjectSchema':
          result = bridge.getProjectSchema();
          break;
        case 'getDigest':
          result = bridge.getDigest();
          break;
        case 'auditProject':
          result = bridge.auditProject();
          break;
        case 'listLibraryProjects':
          result = bridge.listLibraryProjects();
          break;
        case 'getSessionLog':
          result = bridge.getSessionLog();
          break;
        case 'dryRun': {
          if (!Array.isArray(params.commands)) {
            reply({
              channel: AGENT_POSTMESSAGE_CHANNEL,
              requestId: payload.requestId,
              ok: false,
              error: 'params.commands must be an array.',
            });
            return;
          }
          result = bridge.dryRun(params.commands as AgentCommand[]);
          break;
        }
        case 'dispatch': {
          if (!Array.isArray(params.commands)) {
            reply({
              channel: AGENT_POSTMESSAGE_CHANNEL,
              requestId: payload.requestId,
              ok: false,
              error: 'params.commands must be an array.',
            });
            return;
          }
          result = onDispatchFromPostMessage
            ? onDispatchFromPostMessage(params.commands as AgentCommand[])
            : bridge.dispatch(params.commands as AgentCommand[]);
          break;
        }
        case 'autoFixAll':
          result = bridge.autoFixAll();
          break;
        case 'undo':
          result = bridge.undo();
          break;
        case 'redo':
          result = bridge.redo();
          break;
        case 'seek': {
          const t = typeof params.time === 'number' ? params.time : 0;
          result = bridge.seek(t);
          break;
        }
        case 'captureFrame': {
          const t = typeof params.time === 'number' ? params.time : 0;
          const maxWidth = typeof params.maxWidth === 'number' ? params.maxWidth : undefined;
          result = bridge.captureFrame(t, maxWidth ? { maxWidth } : undefined);
          break;
        }
        case 'captureContactSheet': {
          const times = Array.isArray(params.times)
            ? params.times.filter((v): v is number => typeof v === 'number')
            : [];
          const maxWidth = typeof params.maxWidth === 'number' ? params.maxWidth : undefined;
          result = bridge.captureContactSheet(times, maxWidth ? { maxWidth } : undefined);
          break;
        }
        default:
          reply({
            channel: AGENT_POSTMESSAGE_CHANNEL,
            requestId: payload.requestId,
            ok: false,
            error: `Unsupported RPC method "${String(payload.method)}".`,
          });
          return;
      }

      reply({
        channel: AGENT_POSTMESSAGE_CHANNEL,
        requestId: payload.requestId,
        ok: true,
        result,
      });
    } catch (err) {
      reply({
        channel: AGENT_POSTMESSAGE_CHANNEL,
        requestId: payload.requestId,
        ok: false,
        error: err instanceof Error ? err.message : 'Unexpected agent RPC error.',
      });
    }
  };

  window.addEventListener('message', handleMessage);
  return () => window.removeEventListener('message', handleMessage);
}

interface WebMcpToolRegistration {
  name: string;
  description: string;
  inputSchema: Record<string, unknown>;
  execute: (args: Record<string, unknown>) => Promise<unknown> | unknown;
}

interface NavigatorModelContext {
  registerTool?: (tool: WebMcpToolRegistration) => void | (() => void);
  unregisterTool?: (name: string) => void;
}

/**
 * Gracefully register RustCut tools with emerging browser WebMCP (`navigator.modelContext`)
 * when available, while remaining a safe no-op in standard browsers.
 */
export function registerWebMcpTools(getBridge: () => RustCutAgentBridge): {
  supported: boolean;
  registeredCount: number;
  cleanup: () => void;
} {
  const nav =
    typeof navigator !== 'undefined'
      ? (navigator as Navigator & { modelContext?: NavigatorModelContext })
      : undefined;
  const ctx = nav?.modelContext;

  if (!ctx || typeof ctx.registerTool !== 'function') {
    return { supported: false, registeredCount: 0, cleanup: () => {} };
  }

  const tools: WebMcpToolRegistration[] = [
    {
      name: 'rustcut_get_digest',
      description: 'Read compact JSON digest of the active RustCut video timeline.',
      inputSchema: { type: 'object', properties: {}, additionalProperties: false },
      execute: () => getBridge().getDigest(),
    },
    {
      name: 'rustcut_audit_project',
      description: 'Audit project structure, Stage 1 live-link sync, audio ducking, V1 gaps, and semantic roles.',
      inputSchema: { type: 'object', properties: {}, additionalProperties: false },
      execute: () => getBridge().auditProject(),
    },
    {
      name: 'rustcut_dry_run',
      description: 'Validate a batch of RustCut editing commands without mutating state.',
      inputSchema: {
        type: 'object',
        required: ['commands'],
        properties: { commands: { type: 'array' } },
      },
      execute: (args) => getBridge().dryRun((args.commands ?? []) as AgentCommand[]),
    },
    {
      name: 'rustcut_dispatch',
      description: 'Execute a batch of RustCut editing commands atomically inside 1 Undo step.',
      inputSchema: {
        type: 'object',
        required: ['commands'],
        properties: { commands: { type: 'array' } },
      },
      execute: (args) => getBridge().dispatch((args.commands ?? []) as AgentCommand[]),
    },
    {
      name: 'rustcut_auto_fix_all',
      description: 'Run all safe audit auto-fixes in a single Undo checkpoint.',
      inputSchema: { type: 'object', properties: {}, additionalProperties: false },
      execute: () => getBridge().autoFixAll(),
    },
    {
      name: 'rustcut_capture_frame',
      description: 'Render the composite frame at a timestamp (seconds) as a PNG data URL.',
      inputSchema: {
        type: 'object',
        required: ['time'],
        properties: { time: { type: 'number', minimum: 0 }, maxWidth: { type: 'number' } },
      },
      execute: (args) =>
        getBridge().captureFrame(
          typeof args.time === 'number' ? args.time : 0,
          typeof args.maxWidth === 'number' ? { maxWidth: args.maxWidth } : undefined
        ),
    },
    {
      name: 'rustcut_undo',
      description: 'Undo the last edit or agent command batch.',
      inputSchema: { type: 'object', properties: {}, additionalProperties: false },
      execute: () => getBridge().undo(),
    },
  ];

  const disposers: Array<() => void> = [];
  let registeredCount = 0;

  for (const tool of tools) {
    try {
      const dispose = ctx.registerTool(tool);
      registeredCount++;
      if (typeof dispose === 'function') {
        disposers.push(dispose);
      } else if (typeof ctx.unregisterTool === 'function') {
        disposers.push(() => ctx.unregisterTool?.(tool.name));
      }
    } catch {
      // Skip individual tool registration failures safely
    }
  }

  return {
    supported: true,
    registeredCount,
    cleanup: () => {
      for (const fn of disposers) {
        try {
          fn();
        } catch {
          // Ignore cleanup errors
        }
      }
    },
  };
}
