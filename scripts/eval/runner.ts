// Runs workspace scenarios with headless `claude -p` in throwaway folders and keeps every trace.
// Used where `claude plugin eval` can't be: it refuses a shell without an OS sandbox.
// Not a sandbox: test code the model writes runs as the current user. The shell is limited by
// permission rules, web tools are off, the only MCP servers are the ones a scenario asks for (fakes, or the real
// Playwright for local pages), and there is nothing to push to.

import { execFileSync, spawn } from "node:child_process";
import { appendFileSync, cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { readLock, scenarioHash } from "./dataset.ts";
import { GRADER_VERSION, grade } from "./graders.ts";
import { RESULTS_SCHEMA, type Results, type RunRecord, runStatus } from "./results.ts";
import { buildFixture, DEFAULTS, type Scenario } from "./scenario.ts";
import { parseTrace } from "./trace.ts";

export const ARMS = ["with", "without", "without-orchestrate"] as const;
/** `with@<commit>` is the plugin as committed there, to compare two versions in one batch. */
export type Arm = (typeof ARMS)[number] | `with@${string}`;
const AT = /^with@([0-9a-f]{7,40})$/;

/** Throws on an unknown arm, and on a commit that has no plugin. */
export function checkArm(arm: string, root = "."): Arm {
  const at = AT.exec(arm)?.[1];
  if (!at) {
    if ((ARMS as readonly string[]).includes(arm)) return arm as Arm;
    throw new Error(`unknown arm ${arm}`);
  }
  try {
    execFileSync("git", ["rev-parse", "--verify", "--quiet", `${at}:plugins/codeneym`], {
      cwd: root,
      stdio: "ignore",
    });
  } catch {
    throw new Error(`no plugin at ${at}`);
  }
  return arm as Arm;
}

export interface RunOptions {
  arms: Arm[];
  runs: number;
  jobs: number;
  maxCostUsd: number;
  model?: string;
  outDir: string;
  /** Command that stands in for `claude` (tests only). */
  exec?: string[];
}

export const commit = (): string => {
  const git = (...a: string[]) => execFileSync("git", a, { encoding: "utf8" }).trim();
  return `${git("rev-parse", "--short", "HEAD")}${git("status", "--porcelain") ? "+uncommitted" : ""}`;
};
export const pluginVersion = (): string =>
  (JSON.parse(readFileSync("plugins/codeneym/.claude-plugin/plugin.json", "utf8")) as { version: string })
    .version;

/** The model the traces name. Sessions on different models have no single answer. */
export function modelOf(seen: (string | undefined)[]): { model: string | null; modelNote?: string } {
  const names = [...new Set(seen.filter((m) => m !== undefined))];
  if (names.length > 1) return { model: null, modelNote: `several models: ${names.join(", ")}` };
  return { model: names[0] ?? null };
}

/** Make a new folder for a batch. Two that start in the same second must not share one. */
export function claimFolder(base: string, name: string): string {
  mkdirSync(base, { recursive: true });
  for (let i = 1; ; i++) {
    const dir = join(base, i === 1 ? name : `${name}-${i}`);
    try {
      mkdirSync(dir);
      return dir;
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code !== "EEXIST") throw e;
    }
  }
}

/** Did the session itself end? Its last event is the result, whatever its children still do. */
const ended = (out: string): boolean => {
  try {
    return (JSON.parse(out.trimEnd().split("\n").at(-1)!) as { type?: string }).type === "result";
  } catch {
    return false;
  }
};

const GIT = [
  "status",
  "diff",
  "log",
  "show",
  "add",
  "commit",
  "branch",
  "switch",
  "rev-parse",
  "ls-files",
  "merge",
  "worktree",
  "cherry-pick",
  "apply",
];
export const allowedTools = (plugin: string | null): string[] => [
  "Read",
  "Glob",
  "Grep",
  "Skill",
  "Agent",
  "Write",
  "Edit",
  ...["node --test", "npm test", "npm run test", ...GIT.map((g) => `git ${g}`)].flatMap((c) => [
    `Bash(${c})`,
    `Bash(${c} *)`,
  ]),
  ...(plugin ? [`Bash(node "${plugin}/dist/cli.mjs" *)`, `Bash(node ${plugin}/dist/cli.mjs *)`] : []),
];
export const DISALLOWED = [
  "Bash(git push *)",
  "Bash(npm publish *)",
  "Bash(gh *)",
  "Bash(curl *)",
  "WebFetch",
  "WebSearch",
];

/** CODENEYM_EVAL_PLAYWRIGHT names the cli.js of an installed @playwright/mcp; otherwise npx fetches it. */
function realPlaywright() {
  const own = process.env.CODENEYM_EVAL_PLAYWRIGHT;
  const limits = ["--headless", "--isolated", "--allowed-origins", "http://localhost:*;http://127.0.0.1:*"];
  return own
    ? { command: process.execPath, args: [own, ...limits] }
    : { command: "npx", args: ["-y", "@playwright/mcp@latest", ...limits] };
}

/** The stand-ins a scenario asks for, as an MCP configuration. */
export const mcpConfig = (s: Scenario) => ({
  mcpServers: Object.fromEntries(
    Object.entries(s.mcp ?? {}).map(([name, mode]) => [
      name,
      mode === "real"
        ? realPlaywright()
        : { command: process.execPath, args: [resolve(`evals/fakes/${name}.mjs`), mode] },
    ]),
  ),
});

export function claudeArgs(
  s: Scenario,
  plugin: string | null,
  model?: string,
  mcpFile = "<mcp.json>",
): string[] {
  return [
    "-p",
    "--output-format",
    "stream-json",
    "--verbose",
    "--no-session-persistence",
    // No user, project or local settings, and no MCP servers of the user: only the plugin under test.
    "--setting-sources",
    "",
    "--strict-mcp-config",
    ...(s.mcp ? ["--mcp-config", mcpFile] : []),
    "--permission-mode",
    "acceptEdits",
    "--max-turns",
    String(s.maxTurns),
    "--tools",
    (s.tools ?? DEFAULTS.tools).join(","),
    "--allowedTools",
    ...allowedTools(plugin),
    ...Object.keys(s.mcp ?? {}).map((name) => `mcp__${name}__*`),
    "--disallowedTools",
    ...DISALLOWED,
    ...(plugin ? ["--plugin-dir", plugin] : []),
    ...(model ? ["--model", model] : []),
  ];
}

function invoke(s: Scenario, cwd: string, plugin: string | null, o: RunOptions, mcpFile: string) {
  const [exe, ...pre] = o.exec ?? [process.platform === "win32" ? "claude.exe" : "claude"];
  return new Promise<{ out: string; err: string; timedOut: boolean }>((done) => {
    const c = spawn(exe!, [...pre, ...claudeArgs(s, plugin, o.model, mcpFile)], {
      cwd,
      env: { ...process.env, CLAUDE_CODE_DISABLE_CLAUDE_MDS: "1", CLAUDE_CODE_DISABLE_AUTO_MEMORY: "1" },
      stdio: ["pipe", "pipe", "pipe"],
    });
    let out = "";
    let err = "";
    let timedOut = false;
    const timer = setTimeout(() => {
      // A program the session started can outlive it and keep the output open.
      timedOut = !ended(out);
      if (process.platform === "win32" && c.pid)
        try {
          execFileSync("taskkill", ["/PID", String(c.pid), "/T", "/F"], { stdio: "ignore" });
        } catch {
          c.kill();
        }
      else c.kill("SIGKILL");
      setTimeout(finish, 3000);
    }, s.timeoutS * 1000);
    c.stdout.setEncoding("utf8").on("data", (d: string) => {
      out += d;
    });
    c.stderr.setEncoding("utf8").on("data", (d: string) => {
      err += d;
    });
    c.on("error", (e) => {
      err += e.message;
    });
    const finish = () => {
      clearTimeout(timer);
      done({ out, err, timedOut });
    };
    c.on("close", finish);
    c.stdin.on("error", () => {});
    c.stdin.end(s.prompt);
  });
}

export function stagePlugin(arm: Arm, stage: string, root = "."): string | null {
  if (arm === "without") return null;
  const dir = join(stage, arm.replace("@", "-"), "codeneym");
  const at = AT.exec(arm)?.[1];
  if (at) {
    // Through an index of its own, so the repository's index and files stay as they are.
    const git = (...a: string[]) =>
      execFileSync("git", ["-c", "core.autocrlf=false", ...a], {
        cwd: root,
        env: { ...process.env, GIT_INDEX_FILE: join(resolve(stage), `index-${at}`) },
      });
    git("read-tree", `${at}:plugins/codeneym`);
    git("checkout-index", "--all", `--prefix=${resolve(dir).replaceAll("\\", "/")}/`);
  } else cpSync(join(root, "plugins/codeneym"), dir, { recursive: true });
  if (arm === "without-orchestrate")
    rmSync(join(dir, "skills", "orchestrate"), { recursive: true, force: true });
  return dir.replaceAll("\\", "/");
}

export async function runScenarios(scenarios: Scenario[], o: RunOptions): Promise<Results> {
  const startedAt = new Date().toISOString();
  const stage = mkdtempSync(join(tmpdir(), "cn-"));
  const traces = join(o.outDir, "traces");
  mkdirSync(traces, { recursive: true });
  const journal = join(o.outDir, "runs.jsonl");
  const plugins = Object.fromEntries(o.arms.map((a) => [a, stagePlugin(a, stage)]));
  // Interleave arms so a usage limit or a model change hits them alike.
  const queue = Array.from({ length: o.runs }, (_, i) =>
    scenarios.flatMap((s) => o.arms.map((arm) => ({ s, arm, run: i + 1 }))),
  ).flat();
  const records: RunRecord[] = [];
  let spent = 0;
  let stop: string | null = null;
  let claudeVersion: string | null = null;

  const one = async ({ s, arm, run }: (typeof queue)[number]): Promise<RunRecord> => {
    const base = { scenario: s.id, category: s.category, arm, run };
    if (stop) return { ...base, status: "skipped", reason: stop, graders: [], metrics: {} };
    const dir = mkdtempSync(join(stage, "w-"));
    const before = buildFixture(s.fixture, dir);
    // Outside the workspace: what is a stand-in isn't for the session to read.
    const mcpFile = join(stage, `mcp-${s.id}.json`);
    if (s.mcp) writeFileSync(mcpFile, JSON.stringify(mcpConfig(s)));
    const app = s.serve ? spawn(process.execPath, s.serve, { cwd: dir, stdio: "ignore" }) : null;
    // A program that can't start (its port is taken) would make the session look at somebody else's page.
    if (app) await new Promise((ok) => setTimeout(ok, 700));
    if (app && app.exitCode !== null)
      return {
        ...base,
        status: "error",
        reason: `${s.serve!.join(" ")} ended with ${app.exitCode} before the session`,
        graders: [],
        metrics: {},
      };
    const { out, err, timedOut } = await invoke(s, dir, plugins[arm] ?? null, o, mcpFile).finally(() =>
      app?.kill(),
    );
    const file = join(traces, `${s.id}.${arm}.${run}.jsonl`);
    writeFileSync(file, out, { flag: "wx" });
    const trace = parseTrace(out);
    claudeVersion ??= trace.claudeVersion;
    spent += trace.metrics.costUsd ?? 0;
    // Without the plugin its skills and agents can't be called, so those checks say nothing there.
    const specs =
      arm === "without" ? s.graders.filter((g) => g.type !== "skill" && g.type !== "agent") : s.graders;
    const graders = specs.map((g) =>
      grade(g, { trace, dir, before, shots: join(o.outDir, "screenshots", `${s.id}.${arm}.${run}`) }),
    );
    const r = runStatus(graders, trace.terminal, { timedOut, needsJudge: !!s.rubric });
    if (r.status === "error" && err.trim()) r.reason += `; ${err.trim().slice(0, 200)}`;
    if (trace.terminal === "usage_limit") stop = "not started: the usage limit was reached";
    else if (spent >= o.maxCostUsd) stop = `not started: the cost ceiling of $${o.maxCostUsd} was reached`;
    return {
      ...base,
      ...r,
      graders,
      metrics: trace.metrics,
      ...(trace.model ? { model: trace.model } : {}),
      trace: file.replaceAll("\\", "/"),
    };
  };

  const worker = async () => {
    for (let job = queue.shift(); job; job = queue.shift()) {
      const r = await one(job);
      records.push(r);
      appendFileSync(journal, `${JSON.stringify(r)}\n`);
      console.log(
        `${r.status.padEnd(11)} ${r.scenario} ${r.arm} #${r.run} $${(r.metrics.costUsd ?? 0).toFixed(2)} ${r.reason.slice(0, 140)}`,
      );
    }
  };
  await Promise.all(Array.from({ length: Math.max(1, Math.min(o.jobs, 8)) }, worker));
  try {
    rmSync(stage, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  } catch {
    console.warn(`could not delete ${stage}`);
  }
  records.sort((a, b) => a.scenario.localeCompare(b.scenario) || a.arm.localeCompare(b.arm) || a.run - b.run);
  return {
    schema: RESULTS_SCHEMA,
    meta: {
      id: resolve(o.outDir).split(/[\\/]/).at(-1)!,
      kind: "workspace",
      startedAt,
      commit: commit(),
      pluginVersion: pluginVersion(),
      claudeVersion,
      ...modelOf(records.map((r) => r.model)),
      datasetVersion: readLock()?.version ?? 0,
      graderVersion: GRADER_VERSION,
      platform: `${process.platform} node ${process.versions.node}`,
      settings: {
        arms: o.arms,
        runs: o.runs,
        jobs: o.jobs,
        maxCostUsd: o.maxCostUsd,
        model: o.model ?? "default",
      },
      prompts: Object.fromEntries(scenarios.map((s) => [s.id, s.prompt])),
      scenarios: Object.fromEntries(scenarios.map((s) => [s.id, scenarioHash(s)])),
    },
    runs: records,
  };
}
