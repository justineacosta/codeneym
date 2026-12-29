// Decides whether a Bash/PowerShell command is a verification command whose exit code can serve
// as evidence (HOOKS_AUTOMATION_AND_MCP_DESIGN §2.2 HK-3/4).
//
// Exit-code reliability rules (Stage 3 refinement, see IMPLEMENTATION_STATUS / known issues):
//   - any `||` in the line → not evidence (a failure can be masked);
//   - the runner's output piped into another command (`pnpm test | tail`) → not evidence, because
//     without `pipefail` the exit code is the last command's;
//   - a `;` or `&` after the runner → not evidence (the line's exit code belongs to a later command).
// A runner joined only by `&&` or preceded by `;` is evidence.

import { posix } from "node:path";
import { bare, commandWords, programName, type Segment, tokenize, unwrap } from "./shell-tokenize.ts";

/** One check of a line, as written. */
export interface Run {
  runner: string;
  static?: true;
  /** The project's config names it. */
  configured?: true;
  /** A linter, formatter or type checker, even where the project's config is content with it. */
  lint?: true;
  /** Where the `cd`s and options such as `-C` before it lead; empty when there are none, null when the line doesn't say. */
  dir: string | null;
  /** Assignments before it, and options of programs that start it, such as `uv run`. */
  before: string[];
  /** Everything else on its command: options, values, files. */
  words: string[];
  /** Where a `cd` leads that the check is joined to by `&&`: if that fails, the check doesn't run. */
  cd?: string;
}

export interface Classification {
  isVerification: boolean;
  /** The matched runner, e.g. "pnpm test". */
  runner?: string;
  /** All runners that passed if the line exits 0: `runner` and those before it joined by `&&`. */
  runners?: string[];
  /** The same with folder and arguments; one runner can be there several times. */
  runs?: Run[];
  /** Checks of the line whose result its exit code doesn't say: piped, followed, in parentheses of their own. */
  unread?: Run[];
  /** Where the line's `cd`s leave the shell, like `Run.dir`. */
  end?: string | null;
  /** Only linters, formatters or type checkers ran: they don't show that the code works. */
  static?: true;
  /** When a runner was found but its exit code can't be trusted. */
  unreliable?: "or-operator" | "piped" | "followed";
}

interface Hit {
  name: string;
  static: boolean;
  /** What stands before the program, without the launchers themselves. */
  before?: string[];
  /** What `name` doesn't say. */
  rest: string[];
  /** The folders that options such as `-C` name. */
  dirs?: string[];
  configured?: true;
  lint?: true;
}

/** Options with which a program goes to another folder first. */
const DIR_OPTION: Record<string, RegExp> = {
  npm: /^(-C|--prefix)$/,
  pnpm: /^(-C|--dir)$/,
  yarn: /^--cwd$/,
  bun: /^--cwd$/,
  turbo: /^--cwd$/,
  composer: /^(-d|--working-dir)$/,
  make: /^(-C|--directory)$/,
  go: /^-C$/,
  cargo: /^-C$/,
  uv: /^--directory$/,
  poetry: /^(-C|--directory)$/,
};

/** Does such an option start at `i`? Its folder, and how many words it takes. */
function dirOption(
  program: string,
  words: readonly string[],
  i: number,
): { dir: string; size: number } | null {
  const known = DIR_OPTION[program];
  const [flag = "", ...value] = (words[i] ?? "").split("=");
  if (!known?.test(flag)) return null;
  return value.length ? { dir: value.join("="), size: 1 } : { dir: words[i + 1] ?? "", size: 2 };
}

function dirsIn(program: string, words: readonly string[]): string[] {
  const out: string[] = [];
  for (let i = 0; i < words.length && words[i] !== "--"; i++) {
    const o = dirOption(program, words, i);
    if (o) {
      out.push(o.dir);
      i += o.size - 1;
    }
  }
  return out;
}

/** `make -C app test` as `make test -C app`, and `uv --directory app run x` as `uv run --directory app x`. */
function arranged(words: readonly string[]): string[] {
  const at = words.length - commandWords(words).length;
  const program = programName(words[at] ?? "");
  let i = at + 1;
  if (/^(uv|poetry|make|go|cargo)$/.test(program))
    for (let o = dirOption(program, words, i); o; o = dirOption(program, words, i)) i += o.size;
  return [
    ...words.slice(0, at + 1),
    ...words.slice(i, i + 1),
    ...words.slice(at + 1, i),
    ...words.slice(i + 1),
  ];
}

const LAUNCHER =
  /^(sudo|doas|command|builtin|nohup|time|exec|env|nice|npx|bunx|pnpx|g?timeout|cross-env|uv|poetry|pipenv|pdm|rye|hatch|bundle)$/;

/** What is left of the words before a program when the launchers themselves are taken away. */
function launchOptions(words: readonly string[]): string[] {
  return words.filter((w, i) => {
    const prev = words[i - 1] ?? "";
    if (prev.startsWith("-") && !prev.includes("=")) return true;
    if (LAUNCHER.test(programName(w))) return false;
    // `run` in `uv run`, `exec` in `bundle exec`, `60` in `timeout 60`.
    return !(/^(run|exec)$/.test(w) && LAUNCHER.test(programName(prev))) && !/^[\d.]+[smhd]?$/.test(w);
  });
}

/** Without redirections, whose file is in the same word or in the next one. */
function withoutRedirections(words: readonly string[], raw: string): string[] {
  const out: string[] = [];
  for (let i = 0; i < words.length; i++) {
    const w = words[i]!;
    const to = /^(?:\d*|&|\*)(?:>>?|<{1,3}-?)(.*)$/s.exec(w);
    if (!to || raw.includes(`"${w}`) || raw.includes(`'${w}`)) out.push(w);
    else if (!to[1]) i++;
  }
  return out;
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

/** Tasks such as `lint test` that are checks; null when none is. `rest`: what else is on the command. */
function taskHit(prefix: string, tasks: string[], suffix: string[] = [], rest: string[] = []): Hit | null {
  const checks = tasks.filter((t) => PKG_SCRIPT_RE.test(t));
  if (checks.length === 0) return null;
  return {
    name: [prefix, ...checks, ...suffix].join(" "),
    static: checks.every((t) => STATIC_SCRIPT_RE.test(t)),
    rest: [...tasks.filter((t) => !checks.includes(t)), ...rest],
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
  const quiet: string[] = [];
  let i = 0;
  const flags = () => {
    for (; a[i] !== undefined; i++) {
      if (PM_VALUE[p]!.test(a[i]!)) scope.push(a[i]!, a[++i] ?? "");
      else if (PM_FLAG.test(a[i]!)) scope.push(a[i]!);
      else if (PM_QUIET.test(a[i]!)) quiet.push(a[i]!);
      else break;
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
  // npm reads its options behind the script too; the others hand them on.
  const dirs = dirsIn(p, p === "npm" ? a : scope);
  const hit = script ? taskHit(prefix, [script], [], [...quiet, ...a.slice(i + 1)]) : null;
  if (hit) hit.dirs = dirs;
  if (hit || run) return hit;
  // `pnpm exec vitest`, and `pnpm vitest`: all but npm start installed tools by name.
  if (a[i] === "exec") {
    i++;
    if (a[i] === "--") i++;
  } else if (p === "npm") return null;
  const tool = a[i] ? toolMatch(programName(a[i]!), a.slice(i + 1)) : null;
  return (
    tool && {
      ...tool,
      name: scope.length > 0 ? `${prefix} ${tool.name}` : tool.name,
      rest: [...quiet, ...tool.rest],
      dirs,
    }
  );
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
    const tasks = a.filter((x) => !filters.includes(x));
    const hit = taskHit(p, tasks[0] === "run" ? tasks.slice(1) : tasks, filters);
    return hit && { ...hit, dirs: dirsIn(p, a) };
  }
  if (p === "nx") {
    if (a[0] !== "run-many" && a[0] !== "affected") {
      const project = a[1] && !a[1].startsWith("-") ? [a[1]] : [];
      return taskHit(p, a.slice(0, 1), project, a.slice(1 + project.length));
    }
    const at = a.findIndex((x) => /^(-t|--targets?)(=|$)/.test(x));
    if (at < 0) return null;
    const more = a.slice(at + 1);
    const end = more.findIndex((x) => x.startsWith("-"));
    const inWord = a[at]!.includes("=");
    const named = inWord ? a[at]!.split("=").slice(1) : more.slice(0, end < 0 ? undefined : end);
    return taskHit(
      `nx ${a[0]}`,
      named.flatMap((x) => x.split(",")),
      [],
      [...a.slice(1, at), ...more.slice(inWord ? 0 : named.length)],
    );
  }
  if (p === "composer") {
    const tasks = a.slice(a[0] === "run" || a[0] === "run-script" ? 1 : 0);
    const hit = taskHit(p, tasks.slice(0, 1), [], tasks.slice(1));
    return hit && { ...hit, dirs: dirsIn(p, a) };
  }
  if (p === "deno" && a[0] === "task") return taskHit("deno task", a.slice(1, 2), [], a.slice(2));
  return toolMatch(p, a);
}

function toolMatch(p: string, a: string[]): Hit | null {
  if (checksNothing(a)) return null;
  const name = toolName(p, a);
  if (name === null) return null;
  const rest = [...a];
  // `manage.py test` and `artisan test` don't begin with the program.
  for (const w of name.split(" ").slice(/^(manage\.py|artisan) /.test(name) ? 0 : 1)) {
    const i = rest.findIndex((x) => x.toLowerCase() === w.toLowerCase());
    if (i >= 0) rest.splice(i, 1);
  }
  return { name, static: STATIC_TOOLS.has(name), rest, dirs: dirsIn(p, a) };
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

/** The longest of `commands` that this text is, or starts with. */
function named(text: string, commands: readonly string[]): string | undefined {
  return commands
    .map(normalise)
    .filter((c) => c && (text === c || text.startsWith(`${c} `)))
    .sort((a, b) => b.length - a.length)[0];
}

function matchSegment(
  seg: Segment,
  configured: readonly string[] | null,
  areas: readonly string[],
): Hit | null {
  const words = commandWords(seg.words);
  if (words.length === 0) return null;
  // `command -v pytest` only says where it is.
  const wrappers = seg.words.slice(0, seg.words.length - words.length);
  const at = wrappers.indexOf("command");
  if (at >= 0 && wrappers.slice(at + 1).some((w) => /^-[pvV]*[vV]/.test(w))) return null;
  const text = normalise(words.join(" "));
  const area = named(text, areas);
  /** The words behind this command, which the text of the first ones is. */
  const behind = (cmd: string) => {
    const n = words.findIndex((_, i) => normalise(words.slice(0, i + 1).join(" ")) === cmd);
    return n < 0 ? text.slice(cmd.length).split(" ").filter(Boolean) : words.slice(n + 1);
  };
  const options = (all: readonly string[], left: readonly string[]) =>
    launchOptions(all.slice(0, all.length - left.length));
  const program = programName(words[0]!);
  const isLint = (c: string) => builtin(normalise(c).split(" "))?.static === true;
  const asConfigured = (cmd: string, isStatic: boolean): Hit => ({
    name: cmd,
    ...(isLint(cmd) ? { lint: true as const } : {}),
    static: isStatic,
    before: options(seg.words, words),
    rest: behind(cmd),
    dirs: /^(pnpm|yarn|bun)$/.test(program) ? [] : dirsIn(program, behind(cmd)),
    configured: true,
  });
  if (area) return checksNothing(behind(area)) ? null : asConfigured(area, false);
  if (configured && configured.length > 0) {
    // The longest match, so that `pnpm test --ci` isn't recorded as `pnpm test`.
    const cmd = named(text, configured);
    if (!cmd || checksNothing(behind(cmd))) return null;
    // A project that names only linters has decided that they are enough.
    return asConfigured(cmd, isLint(cmd) && !configured.every(isLint));
  }
  const all = arranged(seg.words);
  const run = unwrap(all);
  const hit = checksNothing(words.slice(1)) ? null : builtin(run);
  if (!hit) return null;
  const before = options(all, run);
  return {
    ...hit,
    before,
    dirs: [...dirsIn("poetry", before), ...(hit.dirs ?? [])],
  };
}

/** The folder a `cd` goes to; null when the line doesn't say, undefined when it isn't one. */
function movesTo(s: Segment): string | null | undefined {
  const [program = "", ...rest] = bare(s.words);
  if (/^(popd|pop-location)$/i.test(program)) return null;
  if (!/^(cd|chdir|sl|pushd|set-location|push-location)$/i.test(program)) return undefined;
  const to = rest.find((w) => !/^(--|\/d|-[LPe]+|-path|-literalpath|-passthru)$/i.test(w));
  return s.more ? null : (to ?? null);
}

function into(dir: string | null, to: string | null): string | null {
  // A pattern or `%VAR%` is for the shell to fill in.
  if (to === null || !to || /[$`*?[{]|%[^%/\\]+%|^[~-]/.test(to)) return null;
  const path = to.replace(/\\/g, "/");
  if (/^(\/|[A-Za-z]:)/.test(path)) return path;
  const joined = dir === null ? null : posix.join(dir, path).replace(/(?<=.)\/$/, "");
  return joined === "." ? "" : joined;
}

/** Does what `s` changes in the shell still hold in this scope? Not outside its parentheses. */
const holdsIn = (s: Segment, next: Segment | undefined, scope: readonly number[]) =>
  s.scope.every((g, i) => scope[i] === g) && s.op !== "|" && next?.op !== "|" && next?.op !== "&";

/** Where the `cd`s of these segments lead, for one in this scope. */
function folderAfter(segments: readonly Segment[], count: number, scope: readonly number[]): string | null {
  let dir: string | null = "";
  for (const [i, s] of segments.slice(0, count).entries()) {
    const to = holdsIn(s, segments[i + 1], scope) ? movesTo(s) : undefined;
    if (to !== undefined) dir = into(dir, to);
  }
  return dir;
}

/** `X=1; `, `export X=1 && ` and `$env:X = 1; ` before a check. */
function assigned(s: Segment): string[] {
  const [first = "", ...rest] = s.words;
  if (/^\$env:/i.test(first)) return [s.words.join("")];
  if (/^(export|set|declare)$/.test(first)) return rest.filter((w) => /^\w+=/.test(w));
  return s.words.every((w) => /^\w+=/.test(w)) ? s.words : [];
}

/** Do only `&&` stand between the first `cd` that holds here and this check? Then it needs the folder to be there. */
function needsFolder(segments: readonly Segment[], at: number): boolean {
  const scope = segments[at]!.scope;
  const first = segments.findIndex(
    (s, i) => i < at && holdsIn(s, segments[i + 1], scope) && movesTo(s) !== undefined,
  );
  return (
    first >= 0 &&
    segments
      .slice(first + 1, at + 1)
      .every((s) => s.op === "&&" || s.outer === "&&" || (s.op === "sub" && !s.outer))
  );
}

/** A shell that takes its commands from what it is given: no script of its own, no `-c`. */
function readsCommands(s: Segment): boolean {
  const [program = "", ...rest] = unwrap(s.words);
  if (!/^(sh|bash|zsh|dash|ksh)$/.test(programName(program))) return false;
  const args = withoutRedirections(rest, s.raw);
  return !args.some((a) => /^-\w*c/.test(a)) && (args.includes("-s") || args.every((a) => a.startsWith("-")));
}

/**
 * The parts of heredocs that such a shell gets, each with what runs before it. The shell is on the line that opens the
 * heredoc: that command, or one joined to it by `|`, `&&` or `||`.
 */
function fedToShell(all: readonly Segment[]): { before: Segment[]; at: number }[] {
  let fed = false;
  return all.flatMap((s, i) => {
    if (!s.heredoc) return [];
    if (!all[i - 1]?.heredoc) {
      fed = false;
      for (let k = i - 1; !fed && all[k] && !all[k]!.heredoc; k--) {
        fed = readsCommands(all[k]!);
        if (all[k]!.op === ";") break;
      }
    }
    if (!fed) return [];
    // What an earlier heredoc held isn't run again.
    let start = i;
    while (all[start - 1]?.heredoc) start--;
    const before = [...all.slice(0, start).filter((x) => !x.heredoc), ...all.slice(start, i + 1)];
    return [{ before, at: before.length - 1 }];
  });
}

/**
 * Classify a command line. `configured` = project `verify.commands`; when non-empty it replaces
 * the built-in runner list (ARCHITECTURE §3.2). `areas` = the checks of `verify.areas`, recognised besides.
 */
export function classifyCommand(
  command: string,
  configured: readonly string[] | null = null,
  areas: readonly string[] = [],
  { powershell = false } = {},
): Classification {
  let all: Segment[];
  try {
    all = tokenize(command, { powershell });
  } catch {
    return { isVerification: false };
  }
  // What a heredoc holds is data: it isn't a check of the line, and doesn't follow one.
  const segments = all.filter((s) => !s.heredoc);
  const hits = segments.map((s) => matchSegment(s, configured, areas));
  const run = (h: Hit, at: number, list: readonly Segment[] = segments): Run => {
    const seg = list[at]!;
    const moved = folderAfter(list, at, seg.scope);
    let dir = moved;
    for (const to of h.dirs ?? []) dir = into(dir, to);
    // What `$( … )` puts there isn't known, but the same text again is the same command.
    const inside = (k: number): string[] => {
      const out: string[] = [];
      if (!list[k]!.more) return out;
      for (let i = k + 1; list[i]?.op === "sub"; i++) out.push(`$(${list[i]!.raw})`);
      return [...out, "$()"];
    };
    const set = list.slice(0, at).flatMap((s, i) => {
      const words = holdsIn(s, list[i + 1], seg.scope) ? assigned(s) : [];
      return words.length ? [...words, ...inside(i)] : [];
    });
    return {
      runner: h.name,
      ...(h.static ? { static: true } : {}),
      ...(h.configured ? { configured: true } : {}),
      ...(h.lint ? { lint: true } : {}),
      dir,
      before: [...set, ...(h.before ?? [])],
      words: [...withoutRedirections(h.rest, seg.raw), ...inside(at)],
      ...(moved && needsFolder(list, at) ? { cd: moved } : {}),
    };
  };
  /** The checks that aren't among `read`. What stands in `$( … )` is no check of the line. */
  const unreadBut = (read: ReadonlySet<number>) => {
    const unread = hits.flatMap((h, i) =>
      h && !read.has(i) && (segments[i]!.op !== "sub" || segments[i]!.outer) ? [run(h, i)] : [],
    );
    // A shell runs these, but what comes of it isn't the line's to say.
    for (const { before, at } of fedToShell(all)) {
      const h = matchSegment(before[at]!, configured, areas);
      if (h) unread.push(run(h, at, before));
    }
    return unread.length ? { unread, end: folderAfter(segments, segments.length, []) } : {};
  };
  // The last runner in the line is the one whose exit code can decide the line's exit code.
  let idx = -1;
  segments.forEach((s, i) => {
    if (s.op !== "sub" && hits[i]) idx = i;
  });
  if (idx < 0) return { isVerification: false, ...unreadBut(new Set()) };
  const last = hits[idx]!;
  const runner = last.name;
  const unreliable = (why: Classification["unreliable"]): Classification => ({
    isVerification: false,
    runner,
    unreliable: why!,
    ...unreadBut(new Set()),
  });
  if (segments.some((s) => s.op === "||")) return unreliable("or-operator");
  if (segments[idx]!.op === "|" || segments[idx]!.op === "&") return unreliable("followed");
  // A `&` that stands around it: in its parentheses or outside them.
  const behind = (s: Segment) => s.background?.every((g, i) => segments[idx]!.scope[i] === g);
  if (segments.slice(idx).some(behind)) return unreliable("followed");
  const after = segments.slice(idx + 1).filter((s) => s.op !== "sub");
  if (after[0]?.op === "|") return unreliable("piped");
  if (after.some((s) => s.op === ";" || s.op === "&" || s.op === "|")) return unreliable("followed");
  const runners = [runner];
  const read = new Set([idx]);
  const runs = [run(last, idx)];
  let onlyStatic = last.static;
  // `runners` stops at an opening parenthesis; `runs` goes on, as `&&` before one has to pass too.
  let inside = false;
  for (let i = idx; segments[i]!.op === "&&" || segments[i]!.outer === "&&"; i--) {
    const prev = segments[i - 1];
    // What stands in `$( … )` doesn't decide the exit code.
    // What a `&` put in the background wasn't waited for.
    if (!prev || prev.op === "|" || prev.background || (prev.op === "sub" && !prev.outer)) break;
    inside ||= prev.op === "sub";
    const r = hits[i - 1];
    if (!r) continue;
    read.add(i - 1);
    runs.unshift(run(r, i - 1));
    if (inside) continue;
    if (!r.static) onlyStatic = false;
    if (!runners.includes(r.name)) runners.unshift(r.name);
  }
  return {
    isVerification: true,
    runner,
    runners,
    runs,
    ...unreadBut(read),
    end: folderAfter(segments, segments.length, []),
    ...(onlyStatic ? { static: true } : {}),
  };
}
