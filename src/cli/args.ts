// Tiny argv parser: positional words, `--flag value`, `--flag=value`, boolean `--json`.

import { CnError } from "../lib/errors.ts";

export interface Parsed {
  positionals: string[];
  flags: Map<string, string | true>;
}

/** Options without a value. */
export const BOOLEAN_FLAGS = new Set(["json", "help", "force", "all", "unrouted", "by-hand"]);

export function parseArgs(argv: readonly string[]): Parsed {
  const positionals: string[] = [];
  const flags = new Map<string, string | true>();
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i]!;
    if (a === "--") {
      positionals.push(...argv.slice(i + 1));
      break;
    }
    if (a.startsWith("--")) {
      const eq = a.indexOf("=");
      const name = eq > 0 ? a.slice(2, eq) : a.slice(2);
      if (eq > 0) flags.set(name, a.slice(eq + 1));
      else if (BOOLEAN_FLAGS.has(name)) flags.set(name, true);
      else {
        const v = argv[i + 1];
        if (v === undefined || v.startsWith("--"))
          throw new CnError("CN_ARG_MISSING", `--${name} needs a value`, 2);
        flags.set(name, v);
        i++;
      }
    } else positionals.push(a);
  }
  return { positionals, flags };
}

export function str(p: Parsed, name: string): string | undefined {
  const v = p.flags.get(name);
  return typeof v === "string" ? v : undefined;
}

export function req(p: Parsed, name: string): string {
  const v = str(p, name);
  if (v === undefined || v === "") throw new CnError("CN_ARG_MISSING", `--${name}`, 2);
  return v;
}

export function bool(p: Parsed, name: string): boolean {
  return p.flags.get(name) === true;
}

export function int(p: Parsed, name: string): number | undefined {
  const v = str(p, name);
  if (v === undefined) return undefined;
  const n = Number(v);
  if (!Number.isInteger(n) || n < 1)
    throw new CnError("CN_ARG_INVALID", `--${name} must be a positive integer`, 2);
  return n;
}
