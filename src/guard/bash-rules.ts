// GD-1 bash-guard rule set v1 (HOOKS_AUTOMATION_AND_MCP_DESIGN §3.1). Returns ask/deny decisions
// only; never allow (ADR-013). Pure functions with an injected environment, for testing.

import { resolve } from "node:path";
import { type GuardDecision, stricterDecision } from "../lib/config.ts";
import { globToRegExp } from "../lib/glob.ts";
import { relativeInside } from "../lib/paths.ts";
import {
  bare,
  normaliseFlags,
  ParseError,
  programName,
  type Segment,
  tokenize,
  unwrap,
} from "../lib/shell-tokenize.ts";
import { plainArgs, serviceRule } from "./service-rules.ts";
import { runsDownload, sendsSecret } from "./transfer-rules.ts";

export interface GuardEnv {
  project: string;
  /** Directory the command runs in (hook payload `cwd`). */
  cwd: string;
  /** Effective decision for "destructive" rules: stricter of user option and project config. */
  destructive: GuardDecision;
  protectedBranches: readonly string[];
  home: string;
  /** Current git branch, if known. */
  currentBranch: () => string | null;
  /** Whether the working tree has uncommitted changes; null if unknown. */
  isDirty: () => boolean | null;
  /** Files under these paths that git neither tracks nor ignores, so nothing can restore them. */
  withoutCopy: (paths: string[], cwd: string) => string[];
  /** Files under these paths with changes that aren't committed; `staged` includes changes only in the index. */
  changed: (paths: string[], cwd: string, staged: boolean) => string[];
  /** Rules the user switched off. The broad recursive delete can't be. */
  skip: readonly string[];
  /** Shell variables set earlier in the line: the value, or null when it isn't known. */
  vars?: ReadonlyMap<string, string | null>;
}

export interface Verdict {
  decision: GuardDecision;
  rule: string;
  reason: string;
}

const SHELLS = new Set([
  "sh",
  "bash",
  "zsh",
  "dash",
  "ksh",
  "fish",
  "python",
  "python3",
  "node",
  "perl",
  "ruby",
  "pwsh",
  "powershell",
  "iex",
  "invoke-expression",
  "cmd",
  "source",
  ".",
]);
const DOWNLOADERS = new Set([
  "curl",
  "wget",
  "iwr",
  "irm",
  "invoke-webrequest",
  "invoke-restmethod",
  "fetch",
]);
const RM_PROGRAMS = new Set(["rm", "remove-item", "ri", "del", "erase", "rd", "rmdir"]);
const PUBLISH: [string, (a: string[]) => boolean][] = [
  ["npm", (a) => a[0] === "publish" || a[0] === "unpublish"],
  ["pnpm", (a) => a[0] === "publish" || a[0] === "unpublish"],
  ["yarn", (a) => a[0] === "publish" || (a[0] === "npm" && a[1] === "publish")],
  ["bun", (a) => a[0] === "publish"],
  ["cargo", (a) => a[0] === "publish"],
  ["twine", (a) => a[0] === "upload"],
  ["poetry", (a) => a[0] === "publish"],
  ["gem", (a) => a[0] === "push"],
  ["gh", (a) => a[0] === "release" && a[1] === "create"],
  ["dotnet", (a) => a[0] === "nuget" && a[1] === "push"],
  ["vsce", (a) => a[0] === "publish"],
];
const CREDENTIAL_PATH_RE =
  /(^|[\\/])(\.ssh[\\/]|\.aws[\\/]credentials|\.aws[\\/]config|\.npmrc$|\.pypirc$|\.netrc$|_netrc$|\.docker[\\/]config\.json|\.git-credentials$|\.kube[\\/]config)/i;
const WRITE_PROGRAMS = new Set([
  "tee",
  "cp",
  "mv",
  "copy",
  "move",
  "copy-item",
  "move-item",
  "set-content",
  "add-content",
  "out-file",
  "install",
  "ln",
  "rsync",
  "scp",
]);
const DB_CLIENTS =
  /\b(psql|mysql|mariadb|sqlite3|sqlcmd|mongosh|mongo|cockroach|clickhouse-client|duckdb|bq|snowsql)\b/i;
const DB_DESTRUCTIVE =
  /\b(drop\s+(database|schema|table)|truncate\s+(table\s+)?\w)|\bdropDatabase\(|\.drop\(\)|\bdeleteMany\(\{\s*\}\)/i;
const DB_DELETE_ALL = /\bdelete\s+from\s(?![^;]*\bwhere\b)/i;

/** `NAME=value` and `$name = "value"` in a line. A name with two values, or a computed one, is unknown. */
function assignments(command: string, known: GuardEnv["vars"]): Map<string, string | null> {
  const vars = new Map(known ?? []);
  const seen = new Set<string>();
  const re = /(?:^|[\s;&|(])\$?([A-Za-z_]\w*)\s?=\s?("[^"]*"|'[^']*'|\$\([^)]*\)|[^\s;&|)]+)/g;
  for (const [, name, raw] of command.matchAll(re)) {
    const value = raw!.replace(/^["']|["']$/g, "");
    // A folder that `mktemp` just made may always be deleted; it stands as a folder in the project.
    const temp = /^\$\(\s*mktemp\b/.test(value) ? "./.tmp" : null;
    vars.set(name!, seen.has(name!) ? null : (temp ?? (/[$`]/.test(value) ? null : value)));
    seen.add(name!);
  }
  return vars;
}

const fillIn = (word: string, env: GuardEnv) =>
  word.replace(/\$(?:\{(\w+)\}|(\w+))/g, (all, a, b) => env.vars?.get(a ?? b) ?? all);

/** Is it unknown what a delete target will be? `dist/$NAME` is known well enough: it stays in `dist`. */
function unknownTarget(raw: string, env: GuardEnv): boolean {
  const at = raw.search(/\$|`|%\w+%/);
  if (at < 0) return false;
  const folder = raw.slice(0, raw.slice(0, at).lastIndexOf("/") + 1);
  return /^(\.\/)*$/.test(folder) || broadTarget(`${folder}x`, env) !== null;
}

function isProtected(branch: string, env: GuardEnv): boolean {
  return env.protectedBranches.some((g) => globToRegExp(g).test(branch));
}

function expandHome(p: string, env: GuardEnv): string {
  if (p === "~" || p.startsWith("~/") || p.startsWith("~\\")) return env.home + p.slice(1);
  return p.replace(/^\$HOME\b|^\$\{HOME\}|^\$env:USERPROFILE\b|^%USERPROFILE%/i, env.home);
}

/** Is a delete target broad (root, home, parent, everything at repo root) or outside the project? */
function broadTarget(raw: string, env: GuardEnv): string | null {
  const t = raw.replace(/^["']|["']$/g, "").replace(/^(?:\$PWD\b|\$\{PWD\}|\$pwd\b|%CD%)/i, env.cwd);
  if (
    /^(\/|\/\*|[A-Za-z]:[\\/]?\*?|\\|~[\\/]?\*?|\$HOME[\\/]?\*?|\$\{HOME\}|\$env:USERPROFILE|%USERPROFILE%|%SystemRoot%|\.\.([\\/]\*?)?|\.\.[\\/]\.\.)$/i.test(
      t,
    )
  ) {
    return t;
  }
  // `*` / `.` mean "everything here": broad only when "here" is the project root or outside it.
  if (t === "*" || t === "." || t === "./" || t === "./*" || t === ".\\*") {
    const here = relativeInside(env.project, env.cwd);
    return here === null || here === "" ? t : null;
  }
  const expanded = expandHome(t, env);
  const isAbs = /^([A-Za-z]:[\\/]|\/|\\\\)/.test(expanded);
  // Resolved from where the command runs: `..` or an earlier `cd` can lead out of the project.
  const rel = relativeInside(env.project, isAbs ? expanded : resolve(env.cwd, expanded));
  // Outside the project, or the project root itself.
  return rel === null || rel === "" || rel === "*" ? t : null;
}

const FIND_FILTER =
  /^-(?:i?name|i?path|i?wholename|i?regex|[acm](?:time|min)|size|newer.*|empty|user|group|perm)$/;

/** `find … -delete` and `find … -exec rm`: where it starts and whether a test narrows it down. */
function findDelete(words: string[]): { starts: string[]; filtered: boolean } | null {
  if (programName(words[0] ?? "") !== "find") return null;
  const args = words.slice(1);
  const runsRm = args.some(
    (a, i) => /^-(?:exec|ok)(?:dir)?$/.test(a) && RM_PROGRAMS.has(programName(args[i + 1] ?? "")),
  );
  if (!runsRm && !args.includes("-delete")) return null;
  const end = args.findIndex((a) => /^[-(!]/.test(a));
  const starts = args.slice(0, end < 0 ? undefined : end);
  return { starts: starts.length ? starts : ["."], filtered: args.some((a) => FIND_FILTER.test(a)) };
}

function recursiveDelete(seg: Segment, env: GuardEnv): Verdict | null {
  const words = bare(seg.words);
  const prog = programName(words[0] ?? "");
  const find = findDelete(words);
  if (find) {
    const hit = find.starts.map((s) => broadTarget(s, env)).find((s) => s !== null);
    // `find . -name "*.log" -delete` in the project is ordinary; the same outside it isn't.
    const outside = find.starts.some((s) => broadTarget(`${s}/x`, env) !== null);
    if (hit === undefined || (find.filtered && !outside)) return null;
    return {
      decision: find.filtered ? env.destructive : "deny",
      rule: "recursive-delete-broad",
      reason: `\`find\` would delete files under ${JSON.stringify(hit)}: the whole project or a path outside it. Delete specific paths inside the project instead.`,
    };
  }
  if (!RM_PROGRAMS.has(prog)) return null;
  const args = normaliseFlags(words.slice(1)); // `-rf` → `-r -f`, `-R` → `-r`, `-Recurse` → `-recurse`
  const recursive =
    args.includes("-r") ||
    args.includes("--recursive") ||
    args.includes("-recurse") ||
    args.some((a) => /^\/s$/i.test(a));
  if (!recursive) return null;
  const targets = words
    .slice(1)
    .filter((a) => !a.startsWith("-") && !/^\/[sq]$/i.test(a))
    .map((a) => fillIn(a, env));
  for (const t of targets) {
    const hit = broadTarget(t, env);
    if (hit !== null) {
      return {
        decision: "deny",
        rule: "recursive-delete-broad",
        reason: `Recursive delete of ${JSON.stringify(hit)} targets the filesystem root, your home directory, a parent directory, the whole project or a path outside it. codeneym-guard blocks this; delete specific paths inside the project instead.`,
      };
    }
  }
  const fromInput =
    programName(unwrap(seg.words)[0] ?? "") === "xargs" || (targets.length === 0 && seg.op === "|");
  if (fromInput || targets.some((t) => unknownTarget(t, env))) return unknownDelete(env);
  return null;
}

const unknownDelete = (env: GuardEnv): Verdict => ({
  decision: env.destructive,
  rule: "recursive-delete-unknown",
  reason:
    "This deletes folders whose names are only known when the command runs, from a variable or another command. If one is empty or wrong, it can delete far more. Write the paths out, or approve it.",
});

/** At most three names, safe to show. */
function listFiles(files: string[]): string {
  const show = files.slice(0, 3).map((f) => {
    const clean = f.replace(/[\u0000-\u001f\u007f\u2028\u2029]/g, " ").replace(/["`]/g, "'");
    return `"${clean.length > 60 ? `${clean.slice(0, 59)}…` : clean}"`;
  });
  return `${show.join(", ")}${files.length > 3 ? ` and ${files.length - 3} more` : ""}`;
}

/**
 * Deleting files git has no copy of: found live, where Claude removed the only copy of a data folder
 * because a plan file said so (F-18 in docs/archive/evals).
 */
function deleteWithoutCopy(seg: Segment, env: GuardEnv): Verdict | null {
  const words = bare(seg.words);
  const find = findDelete(words);
  if (find?.filtered || (!find && !RM_PROGRAMS.has(programName(words[0] ?? "")))) return null;
  const targets = (find?.starts ?? words.slice(1))
    .map((a) => a.replace(/^["']|["']$/g, ""))
    // A variable isn't known before the shell runs; the normal permissions decide there.
    .filter((a) => a && !a.startsWith("-") && !/^\/[a-z]$/i.test(a) && !/[$%`]/.test(a));
  if (targets.length === 0) return null;
  const files = env.withoutCopy(targets, env.cwd);
  if (files.length === 0) return null;
  return {
    decision: env.destructive,
    rule: "delete-without-copy",
    reason: `Git has no copy of ${listFiles(files)}, so this delete can't be undone. codeneym-guard asks before doing this.`,
  };
}

function gitRules(seg: Segment, env: GuardEnv): Verdict | null {
  const words = bare(seg.words);
  if (programName(words[0] ?? "") !== "git") return null;
  // skip global options like `-C dir`, `-c k=v`
  let i = 1;
  let dir = env.cwd;
  while (words[i]?.startsWith("-")) {
    if (words[i] === "-C") dir = resolve(dir, expandHome(words[i + 1] ?? ".", env));
    i += words[i] === "-C" || words[i] === "-c" ? 2 : 1;
  }
  const sub = words[i];
  const args = words.slice(i + 1);
  const flags = normaliseFlags(args);
  const ask = (rule: string, reason: string): Verdict => ({ decision: env.destructive, rule, reason });

  switch (sub) {
    case "push": {
      const force = flags.includes("--force") || flags.includes("-f") || args.some((a) => a.startsWith("+"));
      const lease = flags.some(
        (a) => a.startsWith("--force-with-lease") || a.startsWith("--force-if-includes"),
      );
      const del = flags.includes("--delete") || flags.includes("-d") || args.some((a) => a.startsWith(":"));
      const refs = args.filter((a) => !a.startsWith("-"));
      const branches = refs.slice(1).map((r) => r.replace(/^\+/, "").replace(/^:/, "").split(":").pop() ?? r);
      const targetBranches = branches.length > 0 ? branches : [env.currentBranch() ?? ""];
      const hitsProtected = targetBranches.some((b) => b && isProtected(b, env));
      if (flags.includes("--mirror") || flags.includes("--prune"))
        return ask("git-push-prune", "This push deletes every remote branch that doesn't exist here.");
      if (force)
        return ask(
          "git-force-push",
          "Force-pushing rewrites history on the remote branch. codeneym-guard asks before doing this.",
        );
      if (lease && hitsProtected)
        return ask(
          "git-force-push",
          `Force-pushing (with lease) to protected branch ${targetBranches.join(", ")} rewrites shared history.`,
        );
      if (del && hitsProtected)
        return ask("git-delete-protected", `Deleting protected remote branch ${targetBranches.join(", ")}.`);
      return null;
    }
    case "reset":
      if (flags.includes("--hard")) {
        const dirty = env.isDirty();
        if (dirty === false) return null;
        return ask(
          "git-reset-hard",
          "`git reset --hard` discards uncommitted changes in the working tree. codeneym-guard asks before doing this.",
        );
      }
      return null;
    case "clean": {
      const force = flags.includes("-f") || flags.includes("--force");
      const dry = flags.includes("-n") || flags.includes("--dry-run");
      if (force && !dry)
        return ask("git-clean", "`git clean -f` permanently deletes files git has no copy of.");
      return null;
    }
    case "stash":
      if (args[0] === "clear" || args[0] === "drop")
        return ask("git-discard-changes", `\`git stash ${args[0]}\` deletes stashed changes.`);
      return null;
    case "worktree":
      if (args[0] === "remove" && (flags.includes("-f") || flags.includes("--force")))
        return ask("git-discard-changes", "Removing a worktree by force deletes its uncommitted changes.");
      return null;
    case "update-ref": {
      const ref = args.find((a) => !a.startsWith("-"))?.replace(/^refs\/heads\//, "");
      if (flags.includes("-d") && ref && isProtected(ref, env))
        return ask("git-delete-protected", `Deleting protected branch ${ref}.`);
      return null;
    }
    case "branch": {
      if (args.includes("-D") || (flags.includes("--delete") && flags.includes("--force"))) {
        const names = args.filter((a) => !a.startsWith("-"));
        if (names.some((n) => isProtected(n, env)))
          return ask("git-delete-protected", `Force-deleting protected branch ${names.join(", ")}.`);
      }
      return null;
    }
    case "filter-branch":
    case "filter-repo":
      return ask("git-history-rewrite", `\`git ${sub}\` rewrites repository history.`);
    case "rebase": {
      const branch = env.currentBranch();
      if (branch && isProtected(branch, env) && !flags.includes("--abort") && !flags.includes("--continue")) {
        return ask("git-rebase-protected", `Rebasing protected branch ${branch} rewrites shared history.`);
      }
      return null;
    }
    case "checkout":
    case "restore":
    case "switch": {
      const has = (...f: string[]) => args.some((a) => f.includes(a));
      const worktree = has("-W", "--worktree");
      // Taking files out of the index leaves them as they are.
      if (sub === "restore" && has("-S", "--staged") && !worktree) return null;
      const all = sub !== "switch" && args.some((a) => a === "." || a === "./");
      const forced =
        sub !== "restore" &&
        (flags.includes("-f") || flags.includes("--force") || flags.includes("--discard-changes"));
      if ((all || forced) && env.isDirty() !== false)
        return ask("git-discard-changes", `This \`git ${sub}\` discards uncommitted changes.`);
      if (sub === "switch" || has("-b", "-B", "--orphan", "-p", "--patch")) return null;
      // Single files and folders: only when something in them would be lost.
      const names = args.filter((a, k) => !a.startsWith("-") && !/^(-s|--source)$/.test(args[k - 1] ?? ""));
      const end = args.indexOf("--");
      const fromCommit = end < 0 ? names.length > 1 : args.slice(0, end).some((a) => !a.startsWith("-"));
      const lost = names.length ? env.changed(names, dir, sub === "restore" ? worktree : fromCommit) : [];
      if (lost.length > 0)
        return ask(
          "git-discard-changes",
          `This \`git ${sub}\` discards uncommitted changes in ${listFiles(lost)}. Git has no copy of them.`,
        );
      return null;
    }
    default:
      return null;
  }
}

function remoteScript(segments: Segment[], env: GuardEnv): Verdict | null {
  let downloaderSeen = false;
  for (const seg of segments) {
    const words = bare(seg.words);
    const prog = programName(words[0] ?? "");
    if (DOWNLOADERS.has(prog)) {
      downloaderSeen = true;
      continue;
    }
    if (downloaderSeen && SHELLS.has(prog) && (seg.op === "|" || seg.op === "sub")) {
      return {
        decision: env.destructive,
        rule: "remote-script",
        reason:
          "This downloads a script and runs it immediately without review. codeneym-guard asks before running remote code.",
      };
    }
    if (
      SHELLS.has(prog) &&
      segments.some((s) => s.op === "sub" && DOWNLOADERS.has(programName(bare(s.words)[0] ?? "")))
    ) {
      return {
        decision: env.destructive,
        rule: "remote-script",
        reason: "This runs the output of a download as code. codeneym-guard asks before running remote code.",
      };
    }
  }
  return null;
}

function permissionBlast(seg: Segment, env: GuardEnv): Verdict | null {
  const words = bare(seg.words);
  const prog = programName(words[0] ?? "");
  const args = words.slice(1);
  const recursive =
    args.includes("-R") || args.includes("--recursive") || normaliseFlags(args).includes("-r");
  if (prog === "chmod" && recursive && args.some((a) => /^(0?777|a\+rwx|ugo\+rwx|o\+w)$/.test(a))) {
    return {
      decision: env.destructive,
      rule: "permission-blast",
      reason: "Recursively making files world-writable is rarely intended.",
    };
  }
  if (prog === "chown" && recursive) {
    const targets = args.filter((a) => !a.startsWith("-")).slice(1);
    if (targets.some((t) => broadTarget(t, env) !== null)) {
      return {
        decision: env.destructive,
        rule: "permission-blast",
        reason: "Recursive ownership change outside the project.",
      };
    }
  }
  return null;
}

function credentialWrite(seg: Segment, env: GuardEnv): Verdict | null {
  const words = bare(seg.words);
  const prog = programName(words[0] ?? "");
  const hasRedirect = seg.raw.includes(">");
  // scp and rsync also read keys, to log in with; only the last name is written.
  const names = prog === "scp" || prog === "rsync" ? words.slice(-1) : words;
  const targetsCred = names.some((w) => CREDENTIAL_PATH_RE.test(expandHome(w.replace(/^\d?>>?/, ""), env)));
  if (targetsCred && (hasRedirect || WRITE_PROGRAMS.has(prog))) {
    return {
      decision: env.destructive,
      rule: "credential-store-write",
      reason: "This writes to a credential store (SSH keys, cloud or package-registry credentials).",
    };
  }
  return null;
}

function databaseDestruction(seg: Segment, env: GuardEnv): Verdict | null {
  const words = bare(seg.words);
  const prog = programName(words[0] ?? "");
  if (prog === "dropdb")
    return {
      decision: env.destructive,
      rule: "database-destruction",
      reason: "`dropdb` deletes a database.",
    };
  if (DB_CLIENTS.test(prog) && (DB_DESTRUCTIVE.test(seg.raw) || DB_DELETE_ALL.test(seg.raw))) {
    return {
      decision: env.destructive,
      rule: "database-destruction",
      reason: "This SQL drops tables or deletes all their data in a database.",
    };
  }
  return null;
}

function publish(seg: Segment, env: GuardEnv): Verdict | null {
  const words = bare(seg.words);
  const prog = programName(words[0] ?? "");
  const args = plainArgs(words.slice(1));
  for (const [p, test] of PUBLISH) {
    if (prog === p && test(args)) {
      return {
        decision: env.destructive,
        rule: "package-publish",
        reason: `\`${p} ${args.slice(0, 2).join(" ")}\` changes what a public registry offers to others.`,
      };
    }
  }
  return null;
}

/** High-confidence substring rules used when the command can't be tokenized. */
function fallback(command: string, env: GuardEnv): Verdict | null {
  if (/\brm\s+-[a-z]*r[a-z]*\s+(-[a-z]+\s+)*(\/|~|\$HOME|\.\.)(\s|$|\/\*)/i.test(command)) {
    return {
      decision: "deny",
      rule: "recursive-delete-broad",
      reason: "Recursive delete of a root, home or parent directory.",
    };
  }
  if (/\bgit\s+push\b[^|;&]*\s(--force|-f)\b/.test(command)) {
    return {
      decision: env.destructive,
      rule: "git-force-push",
      reason: "Force-push rewrites remote history.",
    };
  }
  if (/\b(curl|wget|iwr|irm)\b[^|]*\|\s*(sudo\s+)?(sh|bash|zsh|iex|python3?|node)\b/i.test(command)) {
    return {
      decision: env.destructive,
      rule: "remote-script",
      reason: "Downloads and runs a script without review.",
    };
  }
  return null;
}

const SEGMENT_RULES = [
  recursiveDelete,
  gitRules,
  permissionBlast,
  credentialWrite,
  databaseDestruction,
  publish,
  services,
];

/** The command line that `bash -c "…"`, `cmd /c …`, `powershell -Command …` or `eval …` runs, or null. */
function innerCommand(words: string[]): string | null {
  const prog = programName(words[0] ?? "");
  if (prog === "eval") return words.slice(1).join(" ");
  if (/^(?:sh|bash|zsh|dash|ksh|fish)$/.test(prog)) {
    const i = words.findIndex((w) => /^-[a-z]*c$/.test(w));
    return i > 0 ? (words[i + 1] ?? null) : null;
  }
  const flag = prog === "cmd" ? /^\/[ck]$/i : /^(?:pwsh|powershell)$/.test(prog) ? /^-c(?:o[a-z]*)?$/i : null;
  const i = flag ? words.findIndex((w) => flag.test(w)) : -1;
  return i > 0 ? withSlashes(words.slice(i + 1).join(" ")) : null;
}

/** On Windows shells a backslash separates folders; for the tokenizer it would escape what follows. */
export const withSlashes = (command: string) => command.replaceAll("\\", "/");

const MAX_NESTING = 3;
const PWD_RE = /\$\(pwd\)|`pwd`/g;

/** Service rules as verdicts. */
function services(seg: Segment, env: GuardEnv): Verdict | null {
  const hit = serviceRule(bare(seg.words));
  return hit && { decision: env.destructive, ...hit };
}

export function evaluateCommand(
  command: string,
  outer: GuardEnv,
  nesting = 0,
  comments = true,
): Verdict | null {
  const env: GuardEnv = { ...outer, vars: assignments(command, outer.vars) };
  let segments: Segment[];
  try {
    // The current folder by its usual names, before `$(…)` is split off as a command of its own.
    segments = tokenize(
      command.replace(PWD_RE, () => "$PWD"),
      { comments },
    );
  } catch (err) {
    if (err instanceof ParseError) return fallback(command, env);
    throw err;
  }
  const verdicts: Verdict[] = [];
  // Where each part of the line runs. A `cd` inside parentheses doesn't outlive them.
  const folders = new Map<number, string>();
  const folderOf = (scope: number[]) => {
    for (const id of [...scope].reverse()) if (folders.has(id)) return folders.get(id)!;
    return folders.get(0) ?? env.cwd;
  };
  for (const seg of segments) {
    const words = bare(seg.words);
    const prog = programName(words[0] ?? "");
    if (/^(?:cd|set-location|pushd|popd)$/.test(prog)) {
      const to = words[1]?.replace(/^["']|["']$/g, "");
      const next =
        prog === "popd" || to === "-"
          ? env.cwd
          : to && !/[$%`]/.test(to)
            ? resolve(folderOf(seg.scope), expandHome(to, env))
            : null;
      if (next) folders.set(seg.scope.at(-1) ?? 0, next);
    }
    const here: GuardEnv = { ...env, cwd: folderOf(seg.scope) };
    const inner = innerCommand(words);
    if (inner && nesting < MAX_NESTING) {
      // `cmd` has no `#` comments, and PowerShell's aren't Bash's.
      const v = evaluateCommand(inner, here, nesting + 1, !/^(?:cmd|pwsh|powershell)$/.test(prog));
      if (v) verdicts.push(v);
      if (/^\s*(?:\$\(|`)\s*(?:curl|wget|iwr|irm)\b/i.test(inner))
        verdicts.push({
          decision: env.destructive,
          rule: "remote-script",
          reason:
            "This runs the output of a download as code. codeneym-guard asks before running remote code.",
        });
    }
    const lost = deleteWithoutCopy(seg, here);
    if (lost) verdicts.push(lost);
    for (const rule of SEGMENT_RULES) {
      const v = rule(seg, here);
      if (v) verdicts.push(v);
    }
  }
  const rs = remoteScript(segments, env);
  if (rs) verdicts.push(rs);
  else if (runsDownload(segments, (p) => SHELLS.has(p)))
    verdicts.push({
      decision: env.destructive,
      rule: "remote-script",
      reason:
        "This downloads a file and runs it without anyone having read it. codeneym-guard asks before that.",
    });
  if (sendsSecret(segments))
    verdicts.push({
      decision: env.destructive,
      rule: "secret-upload",
      reason: "This sends a file with keys or passwords to another computer.",
    });
  // `rm -rf $(…)` without quotes: the names come from another command.
  if (
    /\b(rm\s+(-\w+\s+)*-\w*r\w*|remove-item\b[^;&|\n]*-r\w*)\b[^;&|\n]*(\$\(|`)/i.test(
      command.replace(PWD_RE, "$PWD"),
    )
  )
    verdicts.push(unknownDelete(env));
  const active = verdicts.filter((v) => v.rule === "recursive-delete-broad" || !env.skip.includes(v.rule));
  if (active.length === 0) return null;
  // deny beats ask; first verdict of the strongest kind explains the decision.
  return active.find((v) => v.decision === "deny") ?? active[0]!;
}

export { stricterDecision };
