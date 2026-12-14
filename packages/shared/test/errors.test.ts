import { describe, expect, it } from "vitest";
import { CodeneymError, ERROR_CATALOG } from "../src/errors.ts";

describe("CodeneymError", () => {
  it("carries code, retryable default false, and catalog entry", () => {
    const e = new CodeneymError("CN_HOOK_TIMEOUT", "slow");
    expect(e.code).toBe("CN_HOOK_TIMEOUT");
    expect(e.retryable).toBe(false);
    expect(e).toBeInstanceOf(Error);
    expect(ERROR_CATALOG[e.code].area).toBe("hook");
  });

  it("keeps cause and userAction", () => {
    const cause = new Error("root");
    const e = new CodeneymError("CN_CONFIG_INVALID", "bad", {
      cause,
      userAction: "fix it",
      retryable: true,
    });
    expect(e.cause).toBe(cause);
    expect(e.userAction).toBe("fix it");
    expect(e.retryable).toBe(true);
  });
});
