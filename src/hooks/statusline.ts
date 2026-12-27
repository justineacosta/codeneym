// The evidence state in a few words, for Claude Code's status line. A plugin can't set the status line itself:
// the user adds one setting (`cli statusline` prints it). It only reads the record, so it stays fast.

import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { checkRules, loadProjectConfig } from "../lib/config.ts";
import { type HookInput, projectDir } from "../lib/hook-io.ts";
import { evidence, readLedger } from "../lib/ledger.ts";
import { safeSessionId } from "../lib/paths.ts";

export function statusText(input: HookInput | null, dataDir: string | undefined): string {
  const id = input?.session_id ? safeSessionId(input.session_id) : null;
  const l = id && dataDir ? readLedger(dataDir, id) : undefined;
  if (!l) return "";
  const ev = evidence(l, checkRules(loadProjectConfig(projectDir(input)).config));
  const n = ev.editsSinceLastPass || 1;
  const words =
    ev.state === "failed"
      ? `${ev.lastFail?.runner || "a check"} failed`
      : ev.state === "waived"
        ? "checks waived"
        : ev.state === "no-changes"
          ? "no changes"
          : ev.state === "verified"
            ? "verified"
            : ev.missing
              ? `${ev.missing.length} check${ev.missing.length === 1 ? "" : "s"} missing`
              : ev.untested
                ? "not tested"
                : `${n} edit${n === 1 ? "" : "s"} unchecked`;
  // Looking for edits made through the shell takes git, which is too slow here.
  const note = ev.state === "verified" && l.shell ? ", shell used since" : "";
  return `codeneym: ${words}${note}`.replace(/[\u0000-\u001f\u007f\u2028\u2029]/g, " ").slice(0, 80);
}

/** A start file in the data folder: its place stays the same when the plugin is updated. */
export function writeLauncher(dataDir: string, root: string): void {
  const file = join(dataDir, "statusline.mjs");
  const target = pathToFileURL(join(root, "dist", "hooks", "statusline.mjs")).href;
  const text = `// Written by codeneym at the start of each session. Starts the installed version's status line.
import { dirname } from "node:path";
import { fileURLToPath } from "node:url";

process.env.CLAUDE_PLUGIN_DATA ??= dirname(fileURLToPath(import.meta.url));
try {
  await import(${JSON.stringify(target)});
} catch {
  // the plugin was removed
}
`;
  if (!existsSync(file) || readFileSync(file, "utf8") !== text) writeFileSync(file, text, "utf8");
}
