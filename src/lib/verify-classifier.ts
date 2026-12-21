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
  /** When a runner was found but its exit code can't be trusted. */
  unreliable?: "or-operator" | "piped" | "followed";
}

type Matcher = (prog: string, args: string[]) => string | null;

const PKG_SCRIPT_RE = /^(test(:.*)?|check(:.*)?|lint(:.*)?|typecheck|type-check|verify|ci)$/;

const builtinMatchers: Matcher[] = [
  (p, a) => {
    if (!["npm", "pnpm", "yarn", "bun"].includes(p)) return null;
    let rest = a;
    if (rest[0] === "run" || rest[0] === "run-script") rest = rest.slice(1);
    if (p === "bun" && rest[0] === "test") return "bun test";
    const s = rest[0];
    if (s && PKG_SCRIPT_RE.test(s)) return `${p} ${s}`;
    if (p !== "npm" && rest[0] === "exec" && rest[1]) return toolMatch(programName(rest[1]), rest.slice(2));
    return null;
  },
  (p, a) =>
    (p === "npx" || p === "bunx" || p === "pnpx") && a[0] ? toolMatch(programName(a[0]), a.slice(1)) : null,
  (p, a) => toolMatch(p, a),
];

function toolMatch(p: string, a: string[]): string | null {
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
      return p;
    case "playwright":
      return a[0] === "test" ? "playwright test" : null;
    case "tsc":
      return a.includes("--noemit") || a.includes("--noEmit") || a.includes("-b") || a.includes("--build")
        ? "tsc --noEmit"
        : null;
    case "biome":
      return ["check", "lint", "ci"].includes(a[0] ?? "") ? `biome ${a[0]}` : null;
    case "ruff":
      return a[0] === "check" || a[0] === undefined || a[0]?.startsWith(".") ? "ruff" : null;
    case "python":
    case "python3":
    case "py":
      if (a[0] === "-m" && ["pytest", "unittest", "tox", "mypy"].includes(a[1] ?? ""))
        return `python -m ${a[1]}`;
      return null;
    case "go":
      return a[0] === "test" || a[0] === "vet" ? `go ${a[0]}` : null;
    case "cargo":
      return ["test", "clippy", "nextest"].includes(a[0] ?? "") ? `cargo ${a[0]}` : null;
    case "dotnet":
      return a[0] === "test" ? "dotnet test" : null;
    case "mvn":
    case "mvnw":
      return a.some((x) => x === "test" || x === "verify") ? "mvn test" : null;
    case "gradle":
    case "gradlew":
      return a.some((x) => x === "test" || x === "check") ? "gradle test" : null;
    case "make":
    case "just":
      return a[0] === "test" || a[0] === "check" ? `${p} ${a[0]}` : null;
    case "deno":
      return a[0] === "test" || a[0] === "check" || a[0] === "lint" ? `deno ${a[0]}` : null;
    case "mix":
      return a[0] === "test" ? "mix test" : null;
    case "bundle":
      return a[0] === "exec" && a[1] === "rspec" ? "rspec" : null;
    case "node":
      return a.includes("--test") ? "node --test" : null;
    case "invoke-pester":
      return "Invoke-Pester";
    default:
      return null;
  }
}

// Flags that make a runner print something and stop, so its exit code 0 proves nothing.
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
]);
const checksNothing = (args: readonly string[]) =>
  args.some((a) => INFO_FLAGS.has(a.toLowerCase().split("=")[0]!) && a !== "-H");

function normalise(s: string): string {
  return s.trim().replace(/\s+/g, " ");
}

function matchSegment(seg: Segment, configured: readonly string[] | null): string | null {
  const words = commandWords(seg.words);
  if (words.length === 0) return null;
  if (configured && configured.length > 0) {
    const text = normalise(words.join(" "));
    // The longest match, so that `pnpm test --ci` isn't recorded as `pnpm test`.
    const cmd = configured
      .map(normalise)
      .filter((c) => c && (text === c || text.startsWith(`${c} `)))
      .sort((a, b) => b.length - a.length)[0];
    return cmd && !checksNothing(text.slice(cmd.length).split(" ")) ? cmd : null;
  }
  const prog = programName(words[0]!);
  const args = words.slice(1);
  if (checksNothing(args)) return null;
  for (const m of builtinMatchers) {
    const hit = m(prog, args);
    if (hit) return hit;
  }
  return null;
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
  const runner = matchSegment(segments[idx]!, configured)!;
  if (segments.some((s) => s.op === "||"))
    return { isVerification: false, runner, unreliable: "or-operator" };
  if (segments[idx]!.op === "|" || segments[idx]!.op === "&")
    return { isVerification: false, runner, unreliable: "followed" };
  const after = segments.slice(idx + 1).filter((s) => s.op !== "sub");
  if (after[0]?.op === "|") return { isVerification: false, runner, unreliable: "piped" };
  if (after.some((s) => s.op === ";" || s.op === "&" || s.op === "|"))
    return { isVerification: false, runner, unreliable: "followed" };
  const runners = [runner];
  for (let i = idx; segments[i]!.op === "&&"; i--) {
    const prev = segments[i - 1];
    if (!prev || prev.op === "|" || prev.op === "sub") break;
    const r = matchSegment(prev, configured);
    if (r && !runners.includes(r)) runners.unshift(r);
  }
  return { isVerification: true, runner, runners };
}
