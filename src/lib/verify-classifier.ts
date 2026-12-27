// Decides whether a Bash/PowerShell command is a verification command whose exit code can serve
// as evidence (HOOKS_AUTOMATION_AND_MCP_DESIGN §2.2 HK-3/4).
//
// Exit-code reliability rules (Stage 3 refinement, see IMPLEMENTATION_STATUS / known issues):
//   - any `||` in the line → not evidence (a failure can be masked);
//   - the runner's output piped into another command (`pnpm test | tail`) → not evidence, because
//     without `pipefail` the exit code is the last command's;
//   - a `;` or `&` after the runner → not evidence (the line's exit code belongs to a later command).
// A runner joined only by `&&` or preceded by `;` is evidence.

import { commandWords, programName, type Segment, tokenize } from "./shell-tokenize.ts";

export interface Classification {
  isVerification: boolean;
  /** The matched runner, e.g. "pnpm test". */
  runner?: string;
  /** All runners that passed if the line exits 0: `runner` and those before it joined by `&&`. */
  runners?: string[];
  /** Only linters, formatters or type checkers ran: they don't show that the code works. */
  static?: true;
  /** When a runner was found but its exit code can't be trusted. */
  unreliable?: "or-operator" | "piped" | "followed";
}

interface Hit {
  name: string;
  static: boolean;
}

const PKG_SCRIPT_RE = /^(test(:.*)?|check(:.*)?|lint(:.*)?|typecheck|type-check|verify|ci)$/;
const STATIC_SCRIPT_RE = /^(lint(:.*)?|typecheck|type-check|check:(types?|lint|format|fmt|style)(:.*)?)$/;
const STATIC_TOOLS = new Set([
  "mypy",
  "python -m mypy",
  "eslint",
  "pyright",
  "tsc --noEmit",
  "vue-tsc --noEmit",
  "svelte-check",
  "biome check",
  "biome lint",
  "biome ci",
  "prettier --check",
  "ruff",
  "ruff format --check",
  "go vet",
  "golangci-lint",
  "cargo clippy",
  "cargo check",
  "cargo fmt --check",
  "deno check",
  "deno lint",
  "flutter analyze",
  "dart analyze",
]);

/** Tasks such as `lint test` that are checks; null when none is. */
function taskHit(prefix: string, tasks: string[], suffix: string[] = []): Hit | null {
  const checks = tasks.filter((t) => PKG_SCRIPT_RE.test(t));
  if (checks.length === 0) return null;
  return {
    name: [prefix, ...checks, ...suffix].join(" "),
    static: checks.every((t) => STATIC_SCRIPT_RE.test(t)),
  };
}

/** Package manager flags before the script: those with a value, and those without. */
const PM_VALUE: Record<string, RegExp> = {
  npm: /^(--prefix|-C|-w|--workspace)$/,
  pnpm: /^(--filter|--filter-prod|-F|-C|--dir)$/,
  yarn: /^(--cwd|workspace)$/,
  bun: /^(--cwd|--filter|-F)$/,
};
const PM_QUIET = /^(-s|--silent|--stream|--parallel)$/;
const PM_FLAG = /^(-r|--recursive|--workspaces|-ws|-w|--workspace-root|--[a-z-]+=.+)$/;

function packageManager(p: string, a: string[]): Hit | null {
  // Part of the name: a pass in one workspace mustn't settle a failure in another.
  const scope: string[] = [];
  let i = 0;
  const flags = () => {
    for (; a[i] !== undefined; i++) {
      if (PM_VALUE[p]!.test(a[i]!)) scope.push(a[i]!, a[++i] ?? "");
      else if (PM_FLAG.test(a[i]!)) scope.push(a[i]!);
      else if (!PM_QUIET.test(a[i]!)) break;
    }
  };
  flags();
  const run = a[i] === "run" || a[i] === "run-script";
  if (run) {
    i++;
    flags();
  }
  const prefix = [p, ...scope].join(" ");
  const script = !run && /^(t|tst)$/.test(a[i] ?? "") && p !== "bun" && p !== "yarn" ? "test" : a[i];
  const hit = script ? taskHit(prefix, [script]) : null;
  if (hit || run) return hit;
  // `pnpm exec vitest`, and `pnpm vitest`: all but npm start installed tools by name.
  if (a[i] === "exec") {
    i++;
    if (a[i] === "--") i++;
  } else if (p === "npm") return null;
  const tool = a[i] ? toolMatch(programName(a[i]!), a.slice(i + 1)) : null;
  return tool && scope.length > 0 ? { ...tool, name: `${prefix} ${tool.name}` } : tool;
}

const RUN_VALUE =
  /^(-p|-C|-k|-s|--(with|with-editable|with-requirements|extra|group|package|python|project|directory|env-file|signal|kill-after))$/;

/** The command that `npx`, `uv run`, `timeout 60` and the like start. */
function unwrap(words: string[]): string[] {
  let w = commandWords(words);
  for (;;) {
    const p = programName(w[0] ?? "");
    let i: number;
    if (/^(npx|bunx|pnpx|g?timeout|cross-env)$/.test(p)) i = 1;
    else if (/^(uv|poetry|pipenv|pdm|rye|hatch)$/.test(p) && w[1] === "run") i = 2;
    else if (p === "bundle" && w[1] === "exec") i = 2;
    else return w;
    while (w[i]?.startsWith("-")) i += RUN_VALUE.test(w[i]!) ? 2 : 1;
    if (p.endsWith("timeout") && !/^[\d.]+[smhd]?$/.test(w[i++] ?? "")) return [];
    w = commandWords(w.slice(i));
  }
}

function builtin(words: string[]): Hit | null {
  const w = unwrap(words);
  const p = programName(w[0] ?? "");
  const a = w.slice(1);
  if (p in PM_VALUE) return packageManager(p, a);
  if (p === "turbo") {
    const filters = a.flatMap((x, i) =>
      x.startsWith("--filter=") ? [x] : /^(--filter|-F)$/.test(x) ? [x, a[i + 1] ?? ""] : [],
    );
    return taskHit(
      p,
      a.filter((x) => !filters.includes(x)),
      filters,
    );
  }
  if (p === "nx") {
    if (a[0] !== "run-many" && a[0] !== "affected")
      return taskHit(p, a.slice(0, 1), a[1] && !a[1].startsWith("-") ? [a[1]] : []);
    const at = a.findIndex((x) => /^(-t|--targets?)(=|$)/.test(x));
    const more = a.slice(at + 1);
    const end = more.findIndex((x) => x.startsWith("-"));
    const named = a[at]?.includes("=")
      ? a[at]!.split("=").slice(1)
      : more.slice(0, end < 0 ? undefined : end);
    return at < 0
      ? null
      : taskHit(
          `nx ${a[0]}`,
          named.flatMap((x) => x.split(",")),
        );
  }
  if (p === "composer")
    return taskHit(p, a.slice(a[0] === "run" || a[0] === "run-script" ? 1 : 0).slice(0, 1));
  if (p === "deno" && a[0] === "task") return taskHit("deno task", a.slice(1, 2));
  return toolMatch(p, a);
}

function toolMatch(p: string, a: string[]): Hit | null {
  if (checksNothing(a)) return null;
  const name = toolName(p, a);
  return name === null ? null : { name, static: STATIC_TOOLS.has(name) };
}

function toolName(p: string, a: string[]): string | null {
  const first = a[0] ?? "";
  /** `<tool> <subcommand>` for the subcommands that check something. */
  const sub = (...known: string[]) => (known.includes(first) ? `${p} ${first}` : null);
  const checking = a.includes("--check") || a.includes("-c");
  switch (p) {
    case "vitest":
    case "jest":
    case "mocha":
    case "ava":
    case "pytest":
    case "phpunit":
    case "rspec":
    case "mypy":
    case "eslint":
    case "pyright":
    case "tox":
    case "nox":
    case "svelte-check":
      return p;
    case "playwright":
    case "dotnet":
    case "mix":
    case "swift":
    case "hatch":
    case "bazel":
    case "bazelisk":
      return sub("test");
    case "flutter":
    case "dart":
      return sub("test", "analyze");
    case "cypress":
      return sub("run");
    case "rails":
    case "rake":
      return sub("test", "spec");
    case "make":
    case "just":
      return sub("test", "check");
    case "deno":
      return sub("test", "check", "lint");
    case "biome":
      return sub("check", "lint", "ci");
    case "tsc":
    case "vue-tsc":
      return a.some((x) => /^(--noemit|-b|--build)$/i.test(x)) ? `${p} --noEmit` : null;
    case "prettier":
      return checking ? "prettier --check" : null;
    case "golangci-lint":
      return first === "run" ? p : null;
    case "ruff":
      if (first === "format") return checking ? "ruff format --check" : null;
      return first === "check" || first === "" || first.startsWith(".") ? "ruff" : null;
    case "python":
    case "python3":
    case "py":
      if (first === "manage.py" && a[1] === "test") return "manage.py test";
      return first === "-m" && ["pytest", "unittest", "tox", "mypy"].includes(a[1] ?? "")
        ? `python -m ${a[1]}`
        : null;
    case "php":
      return first === "artisan" && a[1] === "test" ? "artisan test" : null;
    case "go":
      return a.includes("-c") ? null : sub("test", "vet");
    case "cargo":
      if (first === "fmt") return checking ? "cargo fmt --check" : null;
      return sub("test", "clippy", "nextest", "check");
    case "mvn":
    case "mvnw":
      return a.some((x) => x === "test" || x === "verify") ? "mvn test" : null;
    case "gradle":
    case "gradlew":
      if (a.some((x, i) => /^(-x|--exclude-task)$/.test(x) && /(^|:)test$/.test(a[i + 1] ?? ""))) return null;
      return a.some((x) => x === "test" || x === "check") ? "gradle test" : null;
    case "sbt":
    case "xcodebuild":
      return a.includes("test") ? `${p} test` : null;
    case "zig":
      return first === "build" && a[1] === "test" ? "zig build test" : null;
    case "ctest":
      return a.includes("-N") ? null : p;
    case "node":
      return a.includes("--test") ? "node --test" : null;
    case "invoke-pester":
      return "Invoke-Pester";
    default:
      return null;
  }
}

// Flags that make a runner print something and stop, skip its tests or accept that there are none, so its
// exit code 0 proves nothing.
const INFO_FLAGS = new Set([
  "-h",
  "--help",
  "--version",
  "--listtests",
  "--list-tests",
  "--collect-only",
  "--co",
  "--list",
  "-list",
  "--showconfig",
  "--show-config",
  "--print-config",
  "--dry-run",
  "--no-run",
  "--if-present",
  "--passwithnotests",
]);
const checksNothing = (args: readonly string[]) =>
  args.some(
    (a) =>
      (INFO_FLAGS.has(a.toLowerCase().split("=")[0]!) && a !== "-H") ||
      /^-D(skipTests|maven\.test\.skip)(=true)?$/.test(a),
  );

// What runners print when they found or ran no test, and what they print when at least one ran.
const NO_TESTS =
  /\bno tests? (files? )?(found|to run)\b|\[no test files\]|\brunning 0 tests\b|\bRan 0 tests\b|^\W*tests 0\s*$|^\s*0 passing\b|^\s*Tests:?\s+\d+ skipped(, \d+ total| \(\d+\))/im;
const SOME_TESTS =
  /\brunning [1-9]\d* tests?\b|\bRan [1-9]\d* tests?\b|^\W*tests [1-9]|\b[1-9]\d* (passed|passing|failed)\b|^ok\s+(?!.*\[no tests to run\])\S/im;

/** Does the output of a passing test command say that not one test ran? */
export function ranNoTests(output: string): boolean {
  const text = output.replace(/\u001b\[[\d;]*m/g, "");
  return NO_TESTS.test(text) && !SOME_TESTS.test(text);
}

function normalise(s: string): string {
  return s.trim().replace(/\s+/g, " ");
}

function matchSegment(seg: Segment, configured: readonly string[] | null): Hit | null {
  const words = commandWords(seg.words);
  if (words.length === 0) return null;
  if (configured && configured.length > 0) {
    const text = normalise(words.join(" "));
    // The longest match, so that `pnpm test --ci` isn't recorded as `pnpm test`.
    const cmd = configured
      .map(normalise)
      .filter((c) => c && (text === c || text.startsWith(`${c} `)))
      .sort((a, b) => b.length - a.length)[0];
    if (!cmd || checksNothing(text.slice(cmd.length).split(" "))) return null;
    // A project that names only linters has decided that they are enough.
    const isStatic = (c: string) => builtin(normalise(c).split(" "))?.static === true;
    return { name: cmd, static: isStatic(cmd) && !configured.every(isStatic) };
  }
  return checksNothing(words.slice(1)) ? null : builtin(words);
}

/**
 * Classify a command line. `configured` = project `verify.commands`; when non-empty it replaces
 * the built-in runner list (ARCHITECTURE §3.2).
 */
export function classifyCommand(
  command: string,
  configured: readonly string[] | null = null,
): Classification {
  let segments: Segment[];
  try {
    segments = tokenize(command);
  } catch {
    return { isVerification: false };
  }
  // The last runner in the line is the one whose exit code can decide the line's exit code.
  let idx = -1;
  segments.forEach((s, i) => {
    if (s.op !== "sub" && matchSegment(s, configured) !== null) idx = i;
  });
  if (idx < 0) return { isVerification: false };
  const last = matchSegment(segments[idx]!, configured)!;
  const runner = last.name;
  if (segments.some((s) => s.op === "||"))
    return { isVerification: false, runner, unreliable: "or-operator" };
  if (segments[idx]!.op === "|" || segments[idx]!.op === "&")
    return { isVerification: false, runner, unreliable: "followed" };
  const after = segments.slice(idx + 1).filter((s) => s.op !== "sub");
  if (after[0]?.op === "|") return { isVerification: false, runner, unreliable: "piped" };
  if (after.some((s) => s.op === ";" || s.op === "&" || s.op === "|"))
    return { isVerification: false, runner, unreliable: "followed" };
  const runners = [runner];
  let onlyStatic = last.static;
  for (let i = idx; segments[i]!.op === "&&"; i--) {
    const prev = segments[i - 1];
    if (!prev || prev.op === "|" || prev.op === "sub") break;
    const r = matchSegment(prev, configured);
    if (r && !r.static) onlyStatic = false;
    if (r && !runners.includes(r.name)) runners.unshift(r.name);
  }
  return { isVerification: true, runner, runners, ...(onlyStatic ? { static: true } : {}) };
}
