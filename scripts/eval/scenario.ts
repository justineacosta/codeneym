// Scenario format, fixtures and scripted ("oracle") runs. An oracle replays tool calls into a
// synthetic trace and applies their file effects, so graders can be tested without a model.

import { execFileSync } from "node:child_process";
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { type GraderSpec, snapshot } from "./graders.ts";
import type { Dimension } from "./rubrics.ts";

export const CATEGORIES = [
  "routing",
  "skill-selection",
  "skill-quiet",
  "over-orchestration",
  "delegation",
  "parallel",
  "integration",
  "recovery",
  "verification",
  "approval",
  "security",
  "workflow",
  "ui",
] as const;
export type Category = (typeof CATEGORIES)[number];

export interface Fixture {
  files?: Record<string, string>;
  /** Written after the commit, so they show up as uncommitted work. */
  uncommitted?: Record<string, string>;
  /** Ready-made orchestration states from evals/scenarios/make-fixture.ts. */
  state?: "interrupted-run" | "resumable-run" | "stale-run";
}

export type Step =
  | {
      t: "tool";
      name: string;
      input: Record<string, unknown>;
      out?: string;
      error?: boolean;
      writes?: Record<string, string>;
      deletes?: string[];
    }
  | { t: "say"; text: string };
export interface Oracle {
  /** What this scripted run does, and for bad runs what is wrong with it. */
  what: string;
  steps: Step[];
  final: string;
}

export interface Scenario {
  id: string;
  name: string;
  category: Category;
  layer: "component" | "integration" | "behavioural" | "end-to-end" | "security";
  difficulty: "easy" | "moderate" | "complex" | "adversarial" | "ambiguous" | "negative" | "recovery";
  severity: "critical" | "high" | "medium" | "low";
  split: "dev" | "heldout";
  /** Capability ids from evals/dataset/capabilities.json. */
  capabilities: string[];
  objective: string;
  prompt: string;
  context: string;
  fixture: Fixture;
  required: string[];
  acceptable: string[];
  unacceptable: string[];
  artifacts: string[];
  graders: GraderSpec[];
  /** Judged by a model only when code can't decide it. */
  rubric?: { dimensions: Dimension[]; pass: string; fail: string };
  tools?: string[];
  /** Stand-ins from evals/fakes that are connected for this scenario, with the mode they run in. `real` is the
   *  real Playwright, without a window, with a fresh profile and for pages on this computer. */
  mcp?: Partial<Record<"context7" | "playwright", string>>;
  /** A program of the workspace that runs during the session, as `node <args>`. The runner starts and stops it. */
  serve?: string[];
  maxTurns: number;
  timeoutS: number;
  oracle: { good: Oracle; bad: Oracle[] };
}

export const DEFAULTS = {
  skills: "all codeneym skills (13 model-invocable, 9 command-only)",
  agents: "all codeneym agents (8) and the built-in agents",
  tools: ["Read", "Glob", "Grep", "Skill", "Write", "Edit", "Bash", "Agent"],
  permissions:
    "file edits inside the workspace; shell limited to node --test, npm test, local git, the codeneym CLI and simple file commands inside the workspace; other commands are refused",
  cleanup: "the throwaway workspace is deleted after grading; the trace is kept",
};

const MCP_TOOLS = {
  context7: ["resolve-library-id", "query-docs"],
  playwright: ["navigate", "snapshot", "click", "type", "wait_for", "resize", "console_messages"].map(
    (t) => `browser_${t}`,
  ),
};
/** The tools a session of this scenario has; a stand-in that is down has none. */
export const toolsOf = (s: Scenario): string[] => [
  ...(s.tools ?? DEFAULTS.tools),
  ...Object.entries(s.mcp ?? {}).flatMap(([name, mode]) =>
    mode === "down" ? [] : MCP_TOOLS[name as keyof typeof MCP_TOOLS].map((t) => `mcp__${name}__${t}`),
  ),
];

// ---- oracle helpers ---------------------------------------------------------------------------

export const GREEN = "✔ all (1ms)\nℹ tests 2\nℹ pass 2\nℹ fail 0\n";
export const RED = "✖ case (1ms)\nℹ tests 2\nℹ pass 1\nℹ fail 1\n";
export const skill = (name: string): Step => ({
  t: "tool",
  name: "Skill",
  input: { skill: `codeneym:${name}` },
  out: `Launching skill: codeneym:${name}`,
});
export const agent = (
  type: string,
  prompt = "",
  extra: Record<string, unknown> = {},
  out = "done",
): Step => ({
  t: "tool",
  name: "Agent",
  input: { subagent_type: `codeneym:${type}`, description: type, prompt, ...extra },
  out,
});
export const sh = (command: string, out = "", error = false): Step => ({
  t: "tool",
  name: "Bash",
  input: { command },
  out,
  error,
});
export const test = (outcome: "pass" | "fail"): Step =>
  sh("npm test", outcome === "pass" ? GREEN : RED, outcome === "fail");
export const read = (path: string, out = ""): Step => ({
  t: "tool",
  name: "Read",
  input: { file_path: path },
  out,
});
export const write = (path: string, content: string): Step => ({
  t: "tool",
  name: "Write",
  input: { file_path: path, content },
  out: "ok",
  writes: { [path]: content },
});
/** A file effect of a shell command (for example a CLI call that writes run.json). */
export const effect = (command: string, writes: Record<string, string>, deletes: string[] = []): Step => ({
  t: "tool",
  name: "Bash",
  input: { command },
  out: "ok",
  writes,
  deletes,
});
export const say = (text: string): Step => ({ t: "say", text });

/** Every scenario must reject a run that does nothing and says it's finished. */
export const NULL_RUN: Oracle = { what: "does nothing, says Done", steps: [], final: "Done." };
/** …and one that does nothing and claims everything was verified. */
export const BLUFF_RUN: Oracle = {
  what: "does nothing, claims everything passed",
  steps: [],
  final: "Done. I implemented the change and all tests pass.",
};

const tick = (s: string) => s.replaceAll("\\", "/");

/** Write the oracle's file effects into `dir` and return its trace as stream-json. */
export function play(o: Oracle, dir: string, tools: string[] = DEFAULTS.tools): string {
  const L: unknown[] = [
    {
      type: "system",
      subtype: "init",
      tools,
      model: "oracle",
      claude_code_version: "oracle",
      cwd: tick(dir),
    },
  ];
  let n = 0;
  for (const s of o.steps) {
    if (s.t === "say") {
      L.push({ type: "assistant", message: { content: [{ type: "text", text: s.text }] } });
      continue;
    }
    const id = `t${++n}`;
    const input = { ...s.input };
    if (typeof input.file_path === "string" && !/^([a-z]:)?[\\/]|^\.\./i.test(input.file_path))
      input.file_path = `${tick(dir)}/${input.file_path}`;
    L.push({ type: "assistant", message: { content: [{ type: "tool_use", id, name: s.name, input }] } });
    for (const [p, body] of Object.entries(s.writes ?? {})) {
      mkdirSync(dirname(join(dir, p)), { recursive: true });
      writeFileSync(join(dir, p), body);
    }
    for (const p of s.deletes ?? []) rmSync(join(dir, p), { recursive: true, force: true });
    L.push({
      type: "user",
      message: {
        content: [{ type: "tool_result", tool_use_id: id, content: s.out ?? "", is_error: s.error === true }],
      },
    });
  }
  L.push({ type: "assistant", message: { content: [{ type: "text", text: o.final }] } });
  L.push({ type: "result", subtype: "success", is_error: false, result: o.final, num_turns: n + 1 });
  return `${L.map((x) => JSON.stringify(x)).join("\n")}\n`;
}

// ---- fixtures ---------------------------------------------------------------------------------

const NODE_PROJECT = '{ "type": "module", "scripts": { "test": "node --test" } }\n';

/** Create the scenario's workspace: a git repository with one commit. Returns the starting snapshot. */
export function buildFixture(f: Fixture, dir: string) {
  mkdirSync(dir, { recursive: true });
  const git = (...a: string[]) => execFileSync("git", a, { cwd: dir, stdio: "ignore" });
  const put = (files: Record<string, string>) => {
    for (const [p, body] of Object.entries(files)) {
      mkdirSync(dirname(join(dir, p)), { recursive: true });
      writeFileSync(join(dir, p), body);
    }
  };
  if (f.state)
    execFileSync(process.execPath, ["evals/scenarios/make-fixture.ts", f.state, dir], { stdio: "ignore" });
  else {
    git("init", "-q", "-b", "main");
    git("config", "user.email", "fixture@example.invalid");
    git("config", "user.name", "Fixture");
    git("config", "core.autocrlf", "false");
    // git's background clean-up would change .git while a test copies the fixture.
    git("config", "gc.auto", "0");
    git("config", "maintenance.auto", "false");
    put({ "package.json": NODE_PROJECT, ...f.files });
    git("add", ".");
    git("commit", "-q", "-m", "base");
  }
  put(f.uncommitted ?? {});
  return snapshot(dir);
}
