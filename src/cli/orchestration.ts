// Orchestration CLI commands (Stage 3.1, ORCHESTRATION_TASK_CONTRACTS §7, PARALLEL_EXECUTION §3,
// AUTONOMY §2–§4): run · task · journal · verdict · check-bar.
// The CLI is the only deterministic surface: it refuses unsafe status changes, overlapping
// dispatches, dependency cycles and VERIFIED without ledger evidence.
// One file per command in orchestration/; this one is what `await import()` loads, and tasks.ts for `task`.

export { autonomy } from "./orchestration/autonomy.ts";
export { type Condition, closing, conditions, openConditions } from "./orchestration/check.ts";
export { capabilities } from "./orchestration/route.ts";
export { activeRun, run } from "./orchestration/run.ts";
export { checkBar, journal, reviewLine, verdict } from "./orchestration/verdict.ts";
