// Who approved what: names of authors and reviewers, and whether recorded verdicts add up to an approval.

import type { Verdict } from "./run.ts";

const LEAD =
  /^(?:main|lead|coordinator|orchestrator)(?:[ _-](?:thread|agent|session|conversation))?(?![\w:-])/;

/** One name per person: without `codeneym:`, case, notes or numbering. The main conversation has several names. */
export function actor(name: string): string {
  const s = name
    .trim()
    .toLowerCase()
    .replace(/^codeneym:/, "");
  if (LEAD.test(s)) return "main";
  return (/^[\w:.-]+/.exec(s)?.[0] ?? s).replace(/[-_]?\d+$/, "");
}

export function sameActor(a: string, b: string): boolean {
  return actor(a) === actor(b);
}

export interface Approval {
  /** The latest verdict of the kinds asked for; it has to approve. */
  verdict: Verdict | null;
  /** A later verdict of another kind that doesn't approve. */
  objection: Verdict | null;
}

/**
 * The latest verdict of `kinds` decides. A verdict of another kind can object afterwards, until one of its
 * own kind approves, but it can't stand in for the review or undo its rejection.
 */
export function approval(verdicts: readonly Verdict[], kinds: readonly Verdict["kind"][]): Approval {
  const at = verdicts.findLastIndex((v) => kinds.includes(v.kind));
  const later = new Map<string, Verdict>();
  for (const v of verdicts.slice(at + 1)) later.set(v.kind, v);
  return {
    verdict: verdicts[at] ?? null,
    objection: [...later.values()].find((v) => v.result !== "approve") ?? null,
  };
}
