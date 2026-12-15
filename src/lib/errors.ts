// Error catalogue. Every diagnostic line codeneym prints starts with a CN_<AREA>_<REASON> code
// (HOOKS_AUTOMATION_AND_MCP_DESIGN §4.2) so users can search for it.

export const ERROR_CODES = {
  CN_ARG_MISSING: "A required argument is missing.",
  CN_ARG_INVALID: "An argument has an invalid value.",
  CN_ARG_UNKNOWN_COMMAND: "Unknown command.",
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
