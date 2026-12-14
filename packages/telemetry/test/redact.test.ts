import { describe, expect, it } from "vitest";
import { redactString, redactValue } from "../src/redact.ts";
import { FAKE } from "./fake-secrets.ts";

describe("redactString", () => {
  it("redacts an Anthropic key inside free text", () => {
    expect(redactString(`key ${FAKE.anthropic} used`)).toBe("key [REDACTED:anthropic] used");
  });

  it("redacts AWS access keys and bearer tokens", () => {
    expect(redactString(FAKE.aws)).toBe("[REDACTED:aws-access-key]");
    expect(redactString(`Authorization: ${FAKE.bearer}`)).toBe("Authorization: [REDACTED:bearer]");
  });

  it("leaves ordinary text unchanged", () => {
    expect(redactString("git push origin feature")).toBe("git push origin feature");
  });
});

describe("redactValue", () => {
  it("redacts nested object and array strings without mutating input", () => {
    const input = { a: [FAKE.github], b: { c: 1 } };
    const out = redactValue(input) as { a: string[]; b: { c: number } };
    expect(out.a[0]).toBe("[REDACTED:github-token]");
    expect(out.b.c).toBe(1);
    expect(input.a[0]).toBe(FAKE.github);
  });
});

describe("redactValue limits (final review)", () => {
  it("truncates subtrees past the depth limit instead of returning them raw", () => {
    let deep: Record<string, unknown> = { token: FAKE.github };
    for (let i = 0; i < 12; i++) deep = { n: deep };
    expect(JSON.stringify(redactValue(deep))).not.toContain(FAKE.github);
    expect(JSON.stringify(redactValue(deep))).toContain("[Truncated]");
  });
});
