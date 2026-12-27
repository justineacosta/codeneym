// `ledger summary`, `explain`, `config detect` and `statusline`: what the user wants to see or pass on.

import { existsSync } from "node:fs";
import { join } from "node:path";
import { checkRules, configPath, loadProjectConfig } from "../lib/config.ts";
import { detectChecks } from "../lib/detect.ts";
import { CnError } from "../lib/errors.ts";
import { openText } from "../lib/evidence-text.ts";
import { explainCheck } from "../lib/explain.ts";
import { readJson } from "../lib/fsx.ts";
import { git } from "../lib/git.ts";
import { currentLedger, evidence, type VerifyRecord } from "../lib/ledger.ts";
import { ledgerPath, toPosix } from "../lib/paths.ts";
import { redact } from "../lib/redact.ts";
import { type Parsed, req, str } from "./args.ts";
import { dataDir, ok, project, type Result, sessionId } from "./common.ts";

/** Safe inside a Markdown table and as inline code. */
const cell = (s: string) =>
  redact(s)
    .replace(/[\r\n`]+/g, " ")
    .replaceAll("|", "\\|");

function codeLine(root: string): string {
  try {
    const head = git(root, ["rev-parse", "--short", "HEAD"]).trim();
    const n = git(root, [
      "status",
      "--porcelain",
      "--untracked-files=normal",
      "--",
      ".",
      ":(exclude).codeneym/run",
    ])
      .split("\n")
      .filter(Boolean).length;
    return `Commit \`${head}\`${n ? `; ${n} file${n === 1 ? " isn't" : "s aren't"} committed` : ", nothing uncommitted"}.`;
  } catch {
    return "Not a git repository.";
  }
}

export async function summary(p: Parsed): Promise<Result> {
  const root = project(p);
  const dir = dataDir(p);
  const sid = sessionId(p, root);
  const l = currentLedger(dir, sid);
  if (!l) throw new CnError("CN_LEDGER_UNAVAILABLE", `(${toPosix(ledgerPath(dir, sid))})`, 4);
  const rules = checkRules(loadProjectConfig(root).config);
  const ev = evidence(l, rules);
  // The latest result of each check that still says something about this code.
  const since = rules.areas.length > 0 && ev.state === "verified" ? 0 : l.gen;
  const latest = new Map<string, VerifyRecord>();
  for (const r of l.records)
    if (r.kind === "verify" && r.gen >= since)
      for (const name of r.outcome === "pass" ? (r.runners ?? [r.runner]) : [r.runner]) latest.set(name, r);
  const state =
    ev.state === "verified"
      ? "Verified: tests passed after the last edit, and nothing is failing."
      : ev.state === "waived"
        ? `**Not verified, waived**: ${cell(ev.waiver!.reason)}`
        : ev.state === "no-changes"
          ? "No code was changed in this session."
          : `**Not verified**: ${openText(ev).replace(/^(.+?) (failed|passed)/, "`$1` $2")}.`;
  const lines = ["## Evidence", "", codeLine(root), "", state];
  if (latest.size > 0) {
    lines.push("", "| Check | Result | When (UTC) |", "|---|---|---|");
    for (const [name, r] of latest)
      lines.push(
        `| \`${cell(name)}\` | ${r.outcome === "pass" ? `passed${r.static ? " (doesn't run the code)" : ""}` : `**failed** (exit ${r.exit})`} | ${r.at.slice(0, 16).replace("T", " ")} |`,
      );
  }
  const work = str(p, "work");
  if (work) {
    const { reviewLine } = await import("./orchestration.ts");
    lines.push("", reviewLine(p, root, work));
  }
  lines.push(
    "",
    "Recorded by codeneym from the exit codes of the checks. It shows what ran, not how good the tests are.",
  );
  return ok("summary", lines.join("\n"), { evidence: ev, checks: Object.fromEntries(latest) });
}

export function explain(p: Parsed): Result {
  const { counts, text } = explainCheck(req(p, "command"), loadProjectConfig(project(p)).config);
  return ok("explain", text, { counts }, counts ? 0 : 1);
}

export function detect(p: Parsed): Result {
  const root = project(p);
  const cfg = loadProjectConfig(root);
  const { commands, areas } = cfg.config.verify;
  if (commands.length || areas.length)
    return ok(
      "detect",
      `.codeneym/config.json already names its checks: ${[...commands, ...areas.flatMap((a) => a.commands)].join(", ")}`,
      { commands, areas },
    );
  const found = detectChecks(root);
  if (!found.commands.length && !found.areas.length)
    return ok("detect", "No checks found in the project's files. Name them in verify.commands.", found, 1);
  const path = configPath(root);
  const old = existsSync(path) ? readJson<Record<string, unknown>>(path) : undefined;
  const verify = {
    ...(typeof old?.verify === "object" ? old.verify : {}),
    ...(found.commands.length ? { commands: found.commands } : {}),
    ...(found.areas.length ? { areas: found.areas } : {}),
  };
  const text = JSON.stringify({ version: 1, ...old, verify }, null, 2);
  return ok(
    "detect",
    `Suggestion for .codeneym/config.json, not written:\n${text}\nOnly the checks named there will count. Leave out what is slow or needs services.`,
    { ...found, config: { version: 1, ...old, verify } },
  );
}

export function statusline(p: Parsed): Result {
  const file = toPosix(join(dataDir(p), "statusline.mjs"));
  const setting = { statusLine: { type: "command", command: `node "${file}"` } };
  return ok(
    "statusline",
    `To see the evidence state all the time, add this to your ~/.claude/settings.json. It replaces a status line you already have:\n${JSON.stringify(setting, null, 2)}\nThe file is written when a session starts.`,
    setting,
  );
}
