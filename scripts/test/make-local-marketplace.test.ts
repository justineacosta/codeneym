import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { makeLocalMarketplace } from "../make-local-marketplace.ts";

describe("makeLocalMarketplace", () => {
  it("lists every built plugin with a relative source", () => {
    const root = mkdtempSync(join(tmpdir(), "cn-mkt-"));
    mkdirSync(join(root, "p1/.claude-plugin"), { recursive: true });
    writeFileSync(
      join(root, "p1/.claude-plugin/plugin.json"),
      JSON.stringify({ name: "p1", description: "d" }),
    );
    const m = JSON.parse(readFileSync(makeLocalMarketplace(root), "utf8"));
    expect(m.name).toBe("codeneym-dev-local");
    expect(m.plugins).toEqual([{ name: "p1", source: "./p1", description: "d" }]);
  });
});
