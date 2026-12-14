import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { createLogger } from "../src/logger.ts";
import { FAKE } from "./fake-secrets.ts";

describe("createLogger", () => {
  it("never writes a secret from an error message or nested field to the log file", async () => {
    const file = join(mkdtempSync(join(tmpdir(), "cn-log-")), "log.ndjson");
    const log = createLogger({ component: "t", plugin: "p", file, sync: true });
    log.error({ cfg: { token: FAKE.github } }, `failed with ${FAKE.aws}`);
    log.error({ err: new Error(`boom ${FAKE.anthropic}`) }, "x");
    const text = readFileSync(file, "utf8");
    for (const f of [FAKE.github, FAKE.aws, FAKE.anthropic]) expect(text).not.toContain(f);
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
    const e = Object.assign(new Error(`boom ${FAKE.anthropic}`), {
      config: { headers: { Authorization: FAKE.bearer } },
    });
    log.error({ error: e }, "request failed");
    const text = readFileSync(file, "utf8");
    expect(text).not.toContain(FAKE.anthropic);
    expect(text).not.toContain(FAKE.bearer);
    expect(text).toContain("[REDACTED:");
  });
});
