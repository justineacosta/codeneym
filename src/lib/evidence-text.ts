// One wording for "this code isn't verified", for the stop note, the commit check and the pull request summary.

import type { Evidence } from "./ledger.ts";

/** What is open, as part of a sentence. Empty when nothing is. */
export function openText(ev: Evidence): string {
  if (ev.state === "failed")
    return `${ev.lastFail!.runner || "verification"} failed (exit ${ev.lastFail!.exit}) and hasn't passed since`;
  if (ev.state !== "unverified") return "";
  if (ev.missing) return `not run yet on this code: ${ev.missing.join(", ")}`;
  if (ev.untested) return `${ev.untested} passed, but no test has run on this code`;
  const n = ev.editsSinceLastPass || 1;
  return `${n} code edit${n === 1 ? "" : "s"} since the last passing check`;
}
