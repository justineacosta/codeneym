// Opt-in local JSONL debug log (userConfig debugLog). No network, size-capped, redacted.

import { appendFileSync, mkdirSync, renameSync, statSync } from "node:fs";
import { join } from "node:path";
import { logsDir } from "./paths.ts";
import { redact } from "./redact.ts";

const MAX_BYTES = 512 * 1024;

export interface Logger {
  log(event: string, data?: Record<string, unknown>): void;
}

const noop: Logger = { log() {} };

export function createLogger(dataDir: string | undefined, enabled: boolean, component: string): Logger {
  if (!enabled || !dataDir) return noop;
  const dir = logsDir(dataDir);
  const file = join(dir, "codeneym.jsonl");
  return {
    log(event, data) {
      try {
        mkdirSync(dir, { recursive: true });
        try {
          if (statSync(file).size > MAX_BYTES) renameSync(file, join(dir, "codeneym.1.jsonl"));
        } catch {
          // no file yet
        }
        const line = redact(JSON.stringify({ at: new Date().toISOString(), component, event, ...data }));
        appendFileSync(file, `${line}\n`, "utf8");
      } catch {
        // logging must never break a hook
      }
    },
  };
}
