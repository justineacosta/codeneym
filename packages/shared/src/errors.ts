export type ErrorCode =
  | "CN_HOOK_INPUT_INVALID"
  | "CN_HOOK_TIMEOUT"
  | "CN_HOOK_HANDLER_FAILED"
  | "CN_CONFIG_INVALID"
  | "CN_BUILD_CONTRACT_VIOLATION"
  | "CN_BUILD_ENTRY_MISSING";

export const ERROR_CATALOG: Readonly<Record<ErrorCode, { area: string; summary: string }>> = {
  CN_HOOK_INPUT_INVALID: { area: "hook", summary: "Hook input was missing or failed validation" },
  CN_HOOK_TIMEOUT: { area: "hook", summary: "Hook handler exceeded its internal timeout" },
  CN_HOOK_HANDLER_FAILED: { area: "hook", summary: "Hook handler threw an error" },
  CN_CONFIG_INVALID: { area: "config", summary: "A codeneym configuration file is invalid" },
  CN_BUILD_CONTRACT_VIOLATION: { area: "build", summary: "A built plugin violates the contract" },
  CN_BUILD_ENTRY_MISSING: { area: "build", summary: "A build entry point does not exist" },
};

export class CodeneymError extends Error {
  readonly code: ErrorCode;
  readonly retryable: boolean;
  readonly userAction?: string;

  constructor(
    code: ErrorCode,
    message: string,
    opts: { retryable?: boolean; userAction?: string; cause?: unknown } = {},
  ) {
    super(message, opts.cause === undefined ? undefined : { cause: opts.cause });
    this.name = "CodeneymError";
    this.code = code;
    this.retryable = opts.retryable ?? false;
    if (opts.userAction !== undefined) this.userAction = opts.userAction;
  }
}
