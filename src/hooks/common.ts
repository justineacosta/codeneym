import { type CoreOptions, type LoadedConfig, loadProjectConfig, readCoreOptions } from "../lib/config.ts";
import { type HookInput, pluginDataDir, pluginRoot, projectDir } from "../lib/hook-io.ts";
import type { Ledger } from "../lib/ledger.ts";
import { createLogger, type Logger } from "../lib/log.ts";
import { safeSessionId } from "../lib/paths.ts";

export interface HookContext {
  env: NodeJS.ProcessEnv;
  dataDir: string | undefined;
  root: string | undefined;
  project: string;
  sessionId: string | null;
  options: CoreOptions;
  config: LoadedConfig;
  log: Logger;
  now: Date;
}

export function makeContext(
  input: HookInput | null,
  component: string,
  env: NodeJS.ProcessEnv = process.env,
): HookContext {
  const options = readCoreOptions(env);
  const dataDir = pluginDataDir(env);
  const project = projectDir(input, env);
  return {
    env,
    dataDir,
    root: pluginRoot(env),
    project,
    sessionId: input?.session_id ? safeSessionId(input.session_id) : null,
    options,
    config: loadProjectConfig(project),
    log: createLogger(dataDir, options.debugLog, component),
    now: new Date(),
  };
}

/** Leave a sign of life, and what only hooks know, for the command line. */
export function signIn(l: Ledger, ctx: HookContext): void {
  l.lastHookAt = ctx.now.toISOString();
  l.enforcement = ctx.options.enforcement;
}

/** Make a repository-provided string safe to show as data: one line, no control chars, capped. */
export function quoteData(s: string, max = 80): string {
  // Strips control and line-separator characters on purpose.
  const one = s
    .replace(/[\u0000-\u001f\u007f\u2028\u2029]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  const cut = one.length > max ? `${one.slice(0, max - 1)}…` : one;
  return `"${cut.replace(/"/g, "'")}"`;
}

export function agentType(input: HookInput | null): string | null {
  return typeof input?.agent_type === "string" && input.agent_type ? input.agent_type.slice(0, 80) : null;
}
