// Claude Code hook adapter: read the JSON payload from stdin with a timeout, write JSON output
// synchronously, and never throw out of a hook (fail-open, HOOKS_AUTOMATION_AND_MCP_DESIGN §4.3).

import { existsSync, writeSync } from "node:fs";
import { dirname, join, resolve } from "node:path";

/** Fields common to every hook event (hooks reference, "Common input fields"). */
export interface HookInput {
  session_id?: string;
  transcript_path?: string;
  cwd?: string;
  hook_event_name?: string;
  permission_mode?: string;
  agent_id?: string;
  agent_type?: string;
  // event-specific
  source?: string;
  tool_name?: string;
  tool_input?: Record<string, unknown>;
  tool_response?: unknown;
  error?: string;
  is_interrupt?: boolean;
  stop_hook_active?: boolean;
  last_assistant_message?: string;
  [key: string]: unknown;
}

/** Read all of stdin, giving up after `timeoutMs` (Windows stdin edge cases). */
export async function readStdin(timeoutMs = 3000, maxBytes = 8 * 1024 * 1024): Promise<string> {
  if (process.stdin.isTTY) return "";
  return new Promise((resolve) => {
    const chunks: Buffer[] = [];
    let size = 0;
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      process.stdin.removeAllListeners();
      process.stdin.pause();
      resolve(Buffer.concat(chunks).toString("utf8"));
    };
    const timer = setTimeout(finish, timeoutMs);
    process.stdin.on("data", (c: Buffer) => {
      size += c.length;
      if (size <= maxBytes) chunks.push(c);
    });
    process.stdin.on("end", finish);
    process.stdin.on("error", finish);
  });
}

export function parseInput(text: string): HookInput | null {
  if (!text.trim()) return null;
  try {
    const v = JSON.parse(text);
    return typeof v === "object" && v !== null && !Array.isArray(v) ? (v as HookInput) : null;
  } catch {
    return null;
  }
}

/** Write one JSON object to stdout synchronously (safe right before process exit). */
export function emit(output: Record<string, unknown>): void {
  writeSync(1, `${JSON.stringify(output)}\n`);
}

/** Directory for durable plugin state, if Claude Code provided it. */
export function pluginDataDir(env: NodeJS.ProcessEnv = process.env): string | undefined {
  const d = env.CLAUDE_PLUGIN_DATA;
  return d?.trim() ? d : undefined;
}

export function pluginRoot(env: NodeJS.ProcessEnv = process.env): string | undefined {
  const d = env.CLAUDE_PLUGIN_ROOT;
  return d?.trim() ? d : undefined;
}

/**
 * Project directory. The payload `cwd` follows Claude into worktrees and after `cd`, while
 * CLAUDE_PROJECT_DIR stays where the session started (hooks reference, "Worktrees are
 * different"). So: the nearest ancestor of `cwd` that holds `.git` (a directory, or a file in a
 * linked worktree); else CLAUDE_PROJECT_DIR; else `cwd`; else the process cwd.
 */
export function projectDir(input: HookInput | null, env: NodeJS.ProcessEnv = process.env): string {
  const start = input?.cwd || env.CLAUDE_PROJECT_DIR || process.cwd();
  const root = findGitRoot(start);
  return root ?? (env.CLAUDE_PROJECT_DIR || start);
}

export function findGitRoot(start: string): string | null {
  let dir = resolve(start);
  for (let i = 0; i < 64; i++) {
    if (existsSync(join(dir, ".git"))) return dir;
    const parent = dirname(dir);
    if (parent === dir) return null;
    dir = parent;
  }
  return null;
}

/**
 * Run a hook body. Any exception is swallowed (exit 0, no output) unless `onError` returns an
 * output object (used by the guard's opt-in fail-closed mode).
 */
export async function runHook(
  body: (
    input: HookInput | null,
  ) => Promise<Record<string, unknown> | undefined> | Record<string, unknown> | undefined,
  onError?: (err: unknown) => Record<string, unknown> | undefined,
): Promise<void> {
  let out: Record<string, unknown> | undefined;
  try {
    const input = parseInput(await readStdin());
    out = await body(input);
  } catch (err) {
    try {
      out = onError?.(err);
    } catch {
      out = undefined;
    }
  }
  if (out) emit(out);
  process.exitCode = 0;
}
