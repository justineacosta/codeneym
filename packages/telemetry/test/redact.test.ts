import { describe, expect, it } from "vitest";
import { redactString, redactValue } from "../src/redact.ts";

describe("redactString", () => {
  it("redacts an Anthropic key inside free text", () => {
    expect(redactString("key sk-ant-abcdefghijklmnopqrstuvwxyz012345 used")).toBe(
      "key [REDACTED:anthropic] used",
    );
  });

  it("redacts AWS access keys and bearer tokens", () => {
    expect(redactString("AKIAABCDEFGHIJKLMNOP")).toBe("[REDACTED:aws-access-key]");
    expect(redactString("Authorization: Bearer abcdefghijklmnopqrstuvwxyz")).toBe(
      "Authorization: [REDACTED:bearer]",
    );
  });

  it("leaves ordinary text unchanged", () => {
    expect(redactString("git push origin feature")).toBe("git push origin feature");
  });
});

describe("redactValue", () => {
  it("redacts nested object and array strings without mutating input", () => {
    const input = { a: ["ghp_" + "a".repeat(36)], b: { c: 1 } };
    const out = redactValue(input) as { a: string[]; b: { c: number } };
    expect(out.a[0]).toBe("[REDACTED:github-token]");
    expect(out.b.c).toBe(1);
    expect(input.a[0]).toMatch(/^ghp_/);
  });
});

describe("redactValue limits (final review)", () => {
  it("truncates subtrees past the depth limit instead of returning them raw", () => {
    let deep: Record<string, unknown> = { token: `ghp_${"b".repeat(36)}` };
    for (let i = 0; i < 12; i++) deep = { n: deep };
    expect(JSON.stringify(redactValue(deep))).not.toContain("ghp_");
    expect(JSON.stringify(redactValue(deep))).toContain("[Truncated]");
  });
});
