// One check of a command line, as the ledger keeps it: what ran, where, and with what else on its command. Rules that
// compare runs use these three only; nothing on the command is left out without a trace.

import { createHash } from "node:crypto";
import { statSync } from "node:fs";
import { isAbsolute, relative, resolve } from "node:path";
import { findGitRoot } from "./hook-io.ts";
import { relativeInside, samePlace, toPosix } from "./paths.ts";
import { redact } from "./redact.ts";
import type { Classification, Run } from "./verify-classifier.ts";
import { isWorktree } from "./worktree.ts";

const MAX_ARGS = 300;

export interface CheckRun {
  runner: string;
  static?: true;
  /** The tree it ran in: the main tree, a worktree or another repository. In a record: only when it isn't the record's. */
  folder?: string;
  /** Where in that tree; absent at its top. */
  dir?: string;
  /** Everything else on its command, redacted. */
  args?: string;
  /** Absent when it ran as a whole. "named": it only named tests, by file or by name filter. */
  reach?: "named" | "other";
  /** Nobody can tell where it ran. */
  lost?: true;
}

/** What asks a tool for everything, besides nothing at all. A closed list: anything else has to be repeated as it was. */
const WHOLE: Record<string, readonly string[]> = {
  vitest: ["run"],
  "go test": ["./..."],
  eslint: ["."],
  pytest: ["."],
  ruff: [".", "check", "check ."],
  "golangci-lint": ["run", "run ./..."],
};
/** `pnpm --filter api vitest` and `python -m pytest` are these tools too. */
const TOOL =
  /^(?:(?:npm|pnpm|yarn|bun|npx|bunx|python -m)\b.* )?(vitest|go test|eslint|pytest|ruff|golangci-lint)$/;

/** Options that change what a tool prints, or when it gives up, and never which tests it runs. A closed list. */
const OUTPUT: ReadonlyArray<[RegExp, RegExp]> = [
  [/\bpytest$/, /^(-[qvsx]+|--quiet|--verbose|--exitfirst|--no-header|--no-summary|--(tb|color)=\w+)$/],
  [/\bvitest$/, /^--silent$/],
  [/\bjest$/, /^(--silent|--verbose)$/],
  [/\bgo test$/, /^-v$/],
  [/\bcargo test$/, /^(-q|-v|--quiet|--verbose)$/],
];

/** The words of a run that say what it ran. */
function meant({ runner, words }: Run): string[] {
  const quiet = OUTPUT.find(([tool]) => tool.test(runner))?.[1];
  return quiet ? words.filter((w) => !quiet.test(w)) : words;
}

function isWhole(run: Run): boolean {
  const words = meant(run);
  if (run.before.length) return false;
  const tool = TOOL.exec(run.runner)?.[1];
  if (!words.length) return tool !== "go test" || run.configured === true;
  return !!tool && WHOLE[tool]!.includes(words.join(" "));
}

const NAME_FILTER =
  /^(-t|-k|-g|--grep|--testNamePattern|--test-name-pattern|-run|--tests|--filter-name)(=.+)?$/;
/** Their words are tasks, not files, and most of those options mean something else to them. */
const TASK_RUNNER = /^(make|just|gradle|mvn|sbt|xcodebuild|turbo|nx)\b/;

const isFolder = (path: string) => {
  try {
    return statSync(path).isDirectory();
  } catch {
    return false;
  }
};
const exists = (path: string) => statSync(path, { throwIfNoEntry: false }) !== undefined;

/** Is this word a file or folder? "all": it is the folder of the run itself, or one around it. */
function pathWord(word: string, at: string | null): "path" | "all" | null {
  if (!word || /^-|[=$`]/.test(word)) return null;
  const path = word.replace(/\\/g, "/").replace(/(^|\/)\.\.\.$/, "");
  // A solution or project file says what there is to test, not which tests.
  if (/^[./]*$/.test(path) || /\.(sln[xf]?|\w*proj)$/i.test(path)) return "all";
  if (at && relativeInside(resolve(at, path), at) !== null) return "all";
  const there = () => at !== null && !/[*?]/.test(path) && exists(resolve(at, path));
  if (/[*?[\]{}]/.test(path)) return there() ? "path" : null;
  return /\/|\.\w+(::.*|:\d+)?$/.test(path) || (at && isFolder(resolve(at, path))) ? "path" : null;
}

/** Did it only name tests, as somebody does who writes a test first? */
function onlyNames(run: Run, at: string | null): boolean {
  const { runner, before } = run;
  const words = meant(run);
  if (before.length) return false;
  const tasks = TASK_RUNNER.test(runner);
  // `-k` and the like mean something else to bazel.
  const noFilters = /^bazel/.test(runner);
  let filters = 0;
  let paths = 0;
  let all = false;
  let passedOn = !runner.startsWith("npm ");
  for (let i = 0; i < words.length; i++) {
    const w = words[i]!;
    if (w === "--") passedOn = true;
    else if (w === "run" || w === "--test") continue;
    else if (/^-Dtest=./.test(w)) filters++;
    else if (w.startsWith("-")) {
      const filter = NAME_FILTER.exec(w);
      // npm keeps options before `--` to itself, so all tests ran.
      if (!filter || noFilters || !passedOn || (tasks && filter[1] !== "--tests")) return false;
      if (!filter[2] && words[++i] === undefined) return false;
      filters++;
    } else {
      const kind = tasks ? null : pathWord(w, at);
      if (!kind) return false;
      if (kind === "all") all = true;
      else paths++;
    }
  }
  return filters > 0 || (paths > 0 && !all);
}

/** Long arguments are cut, with a hash that keeps two of them apart. */
function argsText(words: readonly string[]): string {
  const text = redact(words.map((w) => (w && !/[\s"]/.test(w) ? w : JSON.stringify(w))).join(" "));
  if (text.length <= MAX_ARGS) return text;
  return `${text.slice(0, MAX_ARGS)}… ${createHash("sha256").update(text).digest("hex").slice(0, 12)}`;
}

// ---- where it ran -------------------------------------------------------------------------------

/** A path of Git Bash or WSL that isn't a drive: where it leads can't be told here. */
const foreign = (path: string) => process.platform === "win32" && /^\/(?![a-z](\/|$))/i.test(path);

/** Git Bash writes `E:/x` as `/e/x`. */
const nativePath = (path: string) =>
  process.platform === "win32" ? path.replace(/^\/([a-z])(?=\/|$)/i, "$1:/") : path;

/**
 * The folder each check of a line ran in, or null. `cwd` is what the hook was told: the shell's folder before the line
 * or, if a `cd` in it lasted, after it. Where those two give different answers, nobody can tell. `absent`: the folder
 * that a `cd` before the check needs is there under no reading.
 */
export function locate(
  cwd: string,
  project: string,
  cls: Classification,
): { place: string | null; absent: boolean }[] {
  const end = cls.end ? nativePath(cls.end) : "";
  const from = (start: string | null, dir: string) => {
    const path = nativePath(dir);
    return isAbsolute(path) ? resolve(path) : start === null ? null : resolve(start, path);
  };
  /** What a check's folder is, for each folder in which the shell may have been before the line. */
  const readings: ((dir: string) => string | null)[] = [];
  const before = !end || isFolder(from(cwd, end)!);
  if (before) readings.push((dir) => from(cwd, dir));
  if (end && !isAbsolute(end)) {
    const up = /^(\.\.(\/|$))+/.exec(end)?.[0] ?? "";
    const down = end.slice(up.length);
    const start = resolve(
      cwd,
      ...down
        .split("/")
        .filter(Boolean)
        .map(() => ".."),
    );
    if (relative(resolve(start, down), resolve(cwd)) === "") {
      if (up) readings.push((dir) => (dir === cls.end ? resolve(cwd) : from(null, dir)));
      else if (!before || relativeInside(project, start) !== null) readings.push((dir) => from(start, dir));
    }
  }
  const placeOf = (dir: string | null) => {
    if (dir === null) return null;
    const places = readings.map((read) => read(dir));
    const [first] = places;
    if (!first || !places.every((p) => p && samePlace(p, first))) return null;
    return isFolder(first) ? first : null;
  };
  const isAbsent = (cd: string | undefined) =>
    cd !== undefined &&
    !foreign(cd) &&
    [from(cwd, cd), ...readings.map((read) => read(cd))].every((p) => p !== null && !isFolder(p));
  return (cls.runs ?? []).map(({ dir, cd }) => ({ place: placeOf(dir), absent: isAbsent(cd) }));
}

/** The tree this folder is in, and where. What isn't in the project or one of its worktrees is a tree of its own. */
function treeOf(project: string, path: string): { folder: string; dir: string } {
  const root = findGitRoot(path);
  const at = (folder: string) => ({ folder: toPosix(folder), dir: relativeInside(folder, path) ?? "" });
  try {
    if (root && !samePlace(root, project) && isWorktree(project, root)) return at(root);
  } catch {
    // git can't say
  }
  return at(relativeInside(project, path) !== null ? project : (root ?? path));
}

/**
 * The checks of a line that ran in the shell's folder `cwd`. `failed`: the line did, so a check behind a `cd` to a folder
 * that isn't there never ran, and is left out.
 */
export function checkRuns(cwd: string, project: string, cls: Classification, failed = false): CheckRun[] {
  const places = locate(cwd, project, cls);
  return (cls.runs ?? []).flatMap((run, i) => {
    if (failed && places[i]!.absent) return [];
    const place = places[i]!.place;
    const args = argsText([...run.before, ...run.words]);
    // A linter on one file is not a test that is written first.
    const names = !run.static && !run.lint && onlyNames(run, place);
    const reach = isWhole(run) ? null : names ? "named" : "other";
    const tree = place && treeOf(project, place);
    const dir = tree && redact(process.platform === "win32" ? tree.dir.toLowerCase() : tree.dir);
    return {
      runner: run.runner,
      ...(run.static ? { static: true as const } : {}),
      ...(tree ? { folder: tree.folder } : { lost: true as const }),
      ...(dir ? { dir } : {}),
      ...(args ? { args } : {}),
      ...(reach ? { reach } : {}),
    };
  });
}

/** What ran, for a reader. */
export const runText = (r: Pick<CheckRun, "runner" | "args" | "dir">): string =>
  `${r.runner}${r.args ? ` ${r.args}` : ""}${r.dir ? ` in ${r.dir}` : ""}`.replace(/\s+/g, " ");
