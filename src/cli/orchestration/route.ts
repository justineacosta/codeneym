// `capabilities`: the route line and the routing index.

import { existsSync } from "node:fs";
import { join } from "node:path";
import { buildIndex, INDEX_TOKEN_BUDGET, indexTokens, renderIndex } from "../../lib/capabilities.ts";
import { TRACKS } from "../../lib/config.ts";
import { CnError } from "../../lib/errors.ts";
import { toPosix } from "../../lib/paths.ts";
import { redact } from "../../lib/redact.ts";
import { LEVELS } from "../../lib/run.ts";
import { bool, type Parsed, str } from "../args.ts";
import { ok, pluginRoot, type Result } from "../common.ts";

export const ROUTE_USAGE =
  'decide the route first: capabilities --level <0-4> --playbook <name> --reason "<two or three reasons>" [--track quick|standard|full] (L0 and L1 need no playbook)';

/**
 * The route line for `capabilities`. Reminders in prose to announce the route were skipped in most
 * runs (F-07 in docs/archive/evals), so the index is only given to a caller that has decided on one.
 */
export function routeLine(
  p: Parsed,
  playbooks: { name: string; minLevel: number; defaultTrack: string }[],
): string {
  const missing = (what: string) => new CnError("CN_ROUTE_MISSING", `${what}; ${ROUTE_USAGE}`, 2);
  const raw = str(p, "level");
  if (raw === undefined) throw missing("no --level");
  const level = Number(raw.replace(/^L/i, ""));
  if (!LEVELS.includes(level as (typeof LEVELS)[number])) throw missing(`--level ${raw} is not 0-4`);
  const reason = redact((str(p, "reason") ?? "").replace(/\s+/g, " ").trim());
  if (reason.length < 10) throw missing("--reason needs a few words");
  const name = str(p, "playbook");
  if (level < 2) return `ROUTE: L${level} (${reason})`;
  if (!name) throw missing(`L${level} needs --playbook`);
  const known = playbooks.find((x) => x.name === name);
  if (!known && name !== "custom")
    throw missing(`no playbook "${name}"; use one of ${playbooks.map((x) => x.name).join(", ")}, or custom`);
  if (known && known.minLevel > level)
    throw missing(`playbook ${name} starts at L${known.minLevel}, not L${level}`);
  const track = str(p, "track") ?? known?.defaultTrack ?? "standard";
  if (!TRACKS.includes(track as (typeof TRACKS)[number])) throw missing(`--track ${track} is unknown`);
  return `ROUTE: L${level} · playbook ${name} · track ${track} (${reason})`;
}

export function capabilities(p: Parsed): Result {
  const root = pluginRoot(p);
  if (!existsSync(join(root, "skills")))
    throw new CnError("CN_ARG_INVALID", `no skills/ under ${toPosix(root)}; pass --plugin-root`, 2);
  const ix = buildIndex(root);
  // --unrouted is for maintainers and checks; the skill never mentions it.
  const route = bool(p, "unrouted") ? null : routeLine(p, ix.playbooks);
  const tokens = indexTokens(ix);
  const text = `${route ? `${route}\nTell the user this line before you change any file.\n\n` : ""}${renderIndex(ix)}`;
  const notes = [
    ix.problems.length
      ? `\nPROBLEMS (${ix.problems.length}):\n${ix.problems.map((x) => `  - ${x}`).join("\n")}`
      : "",
    tokens > INDEX_TOKEN_BUDGET ? `\nOVER BUDGET: ~${tokens} tokens > ${INDEX_TOKEN_BUDGET}` : "",
  ].join("");
  return ok("capabilities", `${text}${notes}`, { route, index: ix, tokens, budget: INDEX_TOKEN_BUDGET });
}
