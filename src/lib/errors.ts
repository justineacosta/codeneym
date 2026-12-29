// Error catalogue. Every diagnostic line codeneym prints starts with a CN_<AREA>_<REASON> code
// (HOOKS_AUTOMATION_AND_MCP_DESIGN §4.2) so users can search for it.

export const ERROR_CODES = {
  CN_ARG_MISSING: "A required argument is missing.",
  CN_ARG_INVALID: "An argument has an invalid value.",
  CN_ARG_UNKNOWN_COMMAND: "Unknown command.",
  CN_ROUTE_MISSING: "No route was given.",
  CN_GIT_NOT_A_REPO: "The current directory is not inside a git repository.",
  CN_GIT_INVALID_RANGE: "The git range could not be resolved.",
  CN_GIT_EMPTY_DIFF: "The diff for the requested range is empty.",
  CN_GIT_FAILED: "A git command failed.",
  CN_PLAN_NOT_FOUND: "The plan file does not exist.",
  CN_PLAN_MALFORMED: "The plan has no recognisable task headings.",
  CN_PLAN_TASK_NOT_FOUND: "The requested task number is not in the plan.",
  CN_WORK_NOT_FOUND: "The work item does not exist. Run `workspace init` first.",
  CN_WORK_INVALID_ID: "Work ids may contain only lowercase letters, digits and hyphens.",
  CN_LEDGER_UNAVAILABLE: "No session ledger found. Hooks may be inactive (see `doctor`).",
  CN_LEDGER_SESSION_UNKNOWN: "No session id was given and none was recorded by the session hook.",
  CN_LEDGER_LOCKED: "The ledger is locked by another process.",
  CN_LEDGER_REASON_TOO_SHORT: "A waiver reason must be at least 15 characters.",
  CN_CONFIG_INVALID: "The project config is invalid.",
  CN_CONFIG_UNREADABLE: "The project config could not be read or parsed.",
  CN_PATH_OUTSIDE: "The path is outside the allowed directory.",
  CN_RUN_NOT_FOUND: "No orchestration run for this work item. Run `run init` first.",
  CN_STATE_UNREADABLE: "A file of this work item can't be read. It was left as it is.",
  CN_RUN_CHAIN_REPEAT: "That playbook already ran in this run; give --reason to repeat it.",
  CN_RUN_HANDOFF: "The current playbook doesn't lead to that one; give --reason to go there anyway.",
  CN_RUN_UNFINISHED: "The run isn't finished; settle what is open, or give --reason.",
  CN_TASK_NOT_FOUND: "The task does not exist in this run.",
  CN_TASK_INVALID: "The task contract is invalid.",
  CN_TASK_TRANSITION: "That status change is not allowed.",
  CN_TASK_DEPENDENCIES: "The task's dependencies are not all VERIFIED.",
  CN_TASK_STALE: "Files of a task that this one builds on changed since it was VERIFIED.",
  CN_TASK_OWNER_UNKNOWN: "The task names an agent or a skill that codeneym doesn't have.",
  CN_TASK_TRACK: "The project wants a stricter track for files of this task.",
  CN_TASK_UNDECIDED: "The task's last attempt left a decision open.",
  CN_TASK_UNAPPROVED: "On the full track a task starts only once the user approved it.",
  CN_TASK_OVERLAP: "The task's files_owned overlap a task that is in progress.",
  CN_TASK_SERIAL: "Another task is in progress and no throughput checkpoint allows parallel work.",
  CN_TASK_ATTEMPTS: "The task has used all its attempts; it needs the user.",
  CN_TASK_UNVERIFIED: "VERIFIED needs a passing ledger record (or a waiver) for the current change.",
  CN_TASK_REVIEW_REQUIRED: "At this level VERIFIED also needs an approving review verdict for the task.",
  CN_TASK_SCOPE: "Files outside the task's files_owned changed.",
  CN_TASK_CYCLE: "The task dependencies contain a cycle.",
  CN_TASK_NOT_INTEGRATED: "What the worker did in its worktree isn't in the main tree.",
  CN_RESULT_MISSING: "The task's result report does not exist.",
  CN_RESULT_INVALID: "The task's result report is invalid.",
  CN_AUTONOMY_INVALID: "The autonomy contract is invalid.",
  CN_AUTONOMY_NOT_SET: "No autonomy contract is set for this run.",
  CN_AUTONOMY_UNPROVEN: "The goal isn't shown to be reached; use --outcome pass or fail for this round.",
  CN_INTEGRATE_CONFLICT: "The worker's files can't be brought over; nothing was written.",
  CN_VERDICT_STALE: "No approving verdict matches the current diff.",
  CN_POLICY_DISABLED: "The project config (.codeneym/config.json orchestration section) switches this off.",
  CN_BAR_LOWERED: "The diff adds skips or suppressions, or deletes tests.",
  CN_INTERNAL: "Unexpected internal error.",
} as const;

export type ErrorCode = keyof typeof ERROR_CODES;

export class CnError extends Error {
  readonly code: ErrorCode;
  readonly exitCode: number;
  constructor(code: ErrorCode, detail?: string, exitCode = 1) {
    super(detail ? `${ERROR_CODES[code]} ${detail}` : ERROR_CODES[code]);
    this.code = code;
    this.exitCode = exitCode;
  }
  /** One diagnostic line: `CN_X_Y: message`. */
  line(): string {
    return `${this.code}: ${this.message}`;
  }
}
