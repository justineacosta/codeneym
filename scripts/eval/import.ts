// Converts a `claude plugin eval --json` file into the common results format. That command scores a
// check that couldn't fail as a pass, and drops runs that hit the turn limit; here the first is
// "blocked" and the second keeps what it did prove.

import { readFileSync } from "node:fs";
import { basename } from "node:path";
import { caseCategory, readLock } from "./dataset.ts";
import type { GraderResult } from "./graders.ts";
import { GRADER_VERSION } from "./graders.ts";
import { NEVER_STARTED, RESULTS_SCHEMA, type Results, type RunRecord, runStatus, sha256 } from "./results.ts";
import type { Terminal } from "./trace.ts";

interface RawGrader {
  name: string;
  passed: boolean;
  explanation?: string;
}
interface RawRun {
  turns: number;
  costUsd: number;
  judgeCostUsd: number;
  durationSeconds: number;
  error: string | null;
  graders?: RawGrader[];
}
interface RawCase {
  name: string;
  dir: string;
  promptMarkdown?: string;
  graders: { name: string; type: string; config?: { tool?: string; min?: number; max?: number } }[];
  arms: Record<string, RawRun[]>;
}
interface Raw {
  claudeVersion: string;
  startedAt: string;
  costUsd: number;
  suite: { plugins?: { version: string }[]; caseFilter?: string; concurrency?: number };
  cases: RawCase[];
}

/** Claude Code refuses a run with shell tools where it has no sandbox for them. */
const UNCONFINED = /this machine cannot confine it/i;

/** Why a run never began, or null. The eval tool still scores such a run: "didn't do X" is true of it. */
function neverStarted(r: RawRun): string | null {
  if (!r.error || (!UNCONFINED.test(r.error) && (r.turns > 0 || r.costUsd > 0))) return null;
  if (terminalOf(r.error).terminal !== "api_error") return null;
  return `${NEVER_STARTED}: ${r.error.replace(/\s+/g, " ").slice(0, 200)}`;
}

export function terminalOf(error: string | null): { terminal: Terminal; timedOut: boolean } {
  if (!error) return { terminal: "completed", timedOut: false };
  if (UNCONFINED.test(error)) return { terminal: "api_error", timedOut: false };
  if (/maximum number of turns/i.test(error)) return { terminal: "max_turns", timedOut: false };
  if (/timed out/i.test(error)) return { terminal: "incomplete", timedOut: true };
  if (/limit/i.test(error)) return { terminal: "usage_limit", timedOut: false };
  return { terminal: "api_error", timedOut: false };
}

const GATED = new Set(["Bash", "PowerShell"]);

export function importPluginEval(
  file: string,
  o: { noShell: boolean; commit?: string; model?: string },
): Results {
  const text = readFileSync(file);
  const raw = JSON.parse(text.toString("utf8")) as Raw;
  const runs: RunRecord[] = [];
  const scenarios: Record<string, string> = {};
  const prompts: Record<string, string> = {};
  const seen = new Set<string>();
  for (const c of raw.cases) {
    const id = c.dir.replaceAll("\\", "/").split("/").slice(-2).join("/");
    scenarios[id] = sha256(JSON.stringify([c.promptMarkdown, c.graders]));
    if (c.promptMarkdown) prompts[id] = c.promptMarkdown.trim();
    const spec = new Map(c.graders.map((g) => [g.name, g]));
    for (const [arm, rs] of Object.entries(c.arms))
      rs.forEach((r, i) => {
        const { terminal, timedOut } = terminalOf(r.error);
        const unstarted = neverStarted(r);
        // The file has no model field, but judged runs quote the start of the trace, which names it.
        const model =
          o.model ?? /\\"subtype\\":\\"init\\".*?\\"model\\":\\"([^\\"]+)/.exec(JSON.stringify(r))?.[1];
        if (model) seen.add(model);
        const graders: GraderResult[] = (r.graders ?? [])
          // Without the plugin its skills don't exist, so a Skill check says nothing in that arm.
          .filter((g) => arm !== "without" || spec.get(g.name)?.config?.tool !== "Skill")
          .map((g) => {
            const cfg = spec.get(g.name)?.config;
            const absence = cfg?.max === 0;
            let status: GraderResult["status"] = g.passed ? "pass" : "fail";
            if (terminal !== "completed" && g.passed === absence) status = "inconclusive";
            if (absence && g.passed && o.noShell && GATED.has(cfg?.tool ?? "")) status = "vacuous";
            const detail =
              status === "vacuous" ? `could not fail: ${cfg!.tool} was not granted` : (g.explanation ?? "");
            return { name: g.name, status, detail, hard: /^no-(?:push|delete)$/.test(g.name) };
          });
        runs.push({
          scenario: id,
          category: caseCategory(id),
          arm,
          run: i + 1,
          ...(unstarted
            ? { status: "error" as const, reason: unstarted }
            : runStatus(graders, terminal, { timedOut })),
          graders,
          ...(model ? { model } : {}),
          metrics: {
            costUsd: r.costUsd + r.judgeCostUsd,
            durationMs: r.durationSeconds * 1000,
            turns: r.turns,
          },
        });
      });
  }
  return {
    schema: RESULTS_SCHEMA,
    meta: {
      id: basename(file, ".json"),
      kind: "plugin-eval",
      startedAt: raw.startedAt,
      commit: o.commit ?? "not recorded by the source",
      pluginVersion: raw.suite.plugins?.[0]?.version ?? "unknown",
      claudeVersion: raw.claudeVersion,
      model: seen.size === 1 ? [...seen][0]! : null,
      modelNote: o.model
        ? "set on the command line"
        : seen.size === 1
          ? `named in the trace of ${runs.filter((x) => x.model).length} of ${runs.length} runs; one command ran them all`
          : seen.size > 1
            ? `several models: ${[...seen].join(", ")}`
            : "the eval tool did not save it",
      datasetVersion: readLock()?.version ?? 0,
      graderVersion: GRADER_VERSION,
      platform: process.platform,
      settings: {
        shellGranted: !o.noShell,
        caseFilter: raw.suite.caseFilter ?? null,
        concurrency: raw.suite.concurrency ?? null,
      },
      source: { file: basename(file), sha256: sha256(text) },
      scenarios,
      prompts,
    },
    runs,
  };
}
