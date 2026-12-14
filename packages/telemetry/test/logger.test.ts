import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { createLogger } from "../src/logger.ts";

describe("createLogger", () => {
  it("never writes a secret from an error message or nested field to the log file", async () => {
    const file = join(mkdtempSync(join(tmpdir(), "cn-log-")), "log.ndjson");
    const log = createLogger({ component: "t", plugin: "p", file, sync: true });
    log.error({ cfg: { token: `ghp_${"a".repeat(36)}` } }, "failed with AKIAABCDEFGHIJKLMNOP");
    log.error({ err: new Error("boom sk-ant-abcdefghijklmnopqrstuvwxyz012345") }, "x");
    const text = readFileSync(file, "utf8");
    expect(text).not.toMatch(/ghp_a{36}|AKIAABCDEFGHIJKLMNOP|sk-ant-abcdef/);
    expect(text).toContain("[REDACTED:github-token]");
    expect(text).toContain("[REDACTED:aws-access-key]");
    const first = JSON.parse(text.split("\n")[0] ?? "{}");
    expect(first.plugin).toBe("p");
    expect(first.component).toBe("t");
  });
});

describe("createLogger errors under any key (final review)", () => {
  it("redacts an Error logged under a key other than err", () => {
    const file = join(mkdtempSync(join(tmpdir(), "cn-log-")), "log.ndjson");
    const log = createLogger({ component: "t", plugin: "p", file, sync: true });
    const e = Object.assign(new Error("boom sk-ant-abcdefghijklmnopqrstuvwxyz012345"), {
      config: { headers: { Authorization: "Bearer abcdefghijklmnopqrstuvwxyz0123" } },
    });
    log.error({ error: e }, "request failed");
    const text = readFileSync(file, "utf8");
    expect(text).not.toMatch(/sk-ant-abcdef|Bearer abcdefghij/);
    expect(text).toContain("[REDACTED:");
  });
});
