import { describe, expect, it } from "vitest";
import { preToolUseInput, sessionStartInput, subagentStartInput } from "../src/hook-schemas.ts";

const base = { session_id: "s", transcript_path: "/t", cwd: "/c" };

describe("hook input schemas", () => {
  it("accepts unknown extra fields (passthrough)", () => {
    const r = preToolUseInput.parse({
      ...base,
      hook_event_name: "PreToolUse",
      tool_name: "Bash",
      tool_input: { command: "ls" },
      scratchpad_dir: "/x",
      effort: { level: "high" },
    });
    expect(r.tool_name).toBe("Bash");
    expect((r as Record<string, unknown>).scratchpad_dir).toBe("/x");
  });

  it("rejects missing tool_name", () => {
    expect(() =>
      preToolUseInput.parse({ ...base, hook_event_name: "PreToolUse", tool_input: {} }),
    ).toThrow();
  });

  it("constrains SessionStart source", () => {
    expect(() =>
      sessionStartInput.parse({ ...base, hook_event_name: "SessionStart", source: "boot" }),
    ).toThrow();
    expect(
      sessionStartInput.parse({ ...base, hook_event_name: "SessionStart", source: "compact" })
        .source,
    ).toBe("compact");
  });

  it("requires agent_type on SubagentStart", () => {
    expect(() =>
      subagentStartInput.parse({ ...base, hook_event_name: "SubagentStart", agent_id: "a" }),
    ).toThrow();
  });
});
