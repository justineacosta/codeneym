// Runs the shipped workflow script with stand-ins for the functions that Claude Code gives it.

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";

const source = readFileSync("plugins/codeneym/workflows/review-lenses.js", "utf8").replace(
  "export const meta",
  "const meta",
);
type Options = { agentType?: string; label: string };
async function lenses(agent: (prompt: string, o: Options) => Promise<unknown>, args: object = {}) {
  const calls: Options[] = [];
  const logs: string[] = [];
  const pipeline = (items: string[], f: (x: string) => Promise<unknown>) =>
    Promise.all(items.map((x) => f(x).catch(() => null)));
  const body = new Function(
    "args",
    "agent",
    "pipeline",
    "phase",
    "log",
    `return (async () => { ${source} })()`,
  );
  const result = (await body(
    { package: "p.md", pluginRoot: "/plugin", ...args },
    (p: string, o: Options) => {
      calls.push(o);
      return agent(p, o);
    },
    pipeline,
    () => {},
    (s: string) => logs.push(s),
  )) as { lenses: { lens: string; result: unknown }[]; failed: string[]; unrestricted: string[] };
  return { result, calls, logs };
}
const fine = { verdict: "APPROVE", findings: [], notChecked: [] };

describe("review-lenses workflow", () => {
  it("runs each lens as an agent whose tools can't change anything", async () => {
    const { result, calls } = await lenses(async () => fine);
    assert.deepEqual(
      calls.map((c) => c.agentType),
      ["codeneym:reviewer", "codeneym:security-auditor", "codeneym:reviewer", "codeneym:reviewer"],
    );
    assert.deepEqual([result.failed, result.unrestricted], [[], []]);
    for (const a of ["reviewer", "security-auditor"]) {
      const tools = /^tools: (.+)$/m.exec(readFileSync(`plugins/codeneym/agents/${a}.md`, "utf8"))![1]!;
      assert.doesNotMatch(tools, /Edit|Write|Bash|PowerShell/, a);
    }
  });
  it("where that agent type isn't available it still reviews, and says that the tools weren't limited", async () => {
    const { result, logs } = await lenses(async (_, o) => {
      if (o.agentType) throw new Error("unknown agent type");
      return fine;
    });
    assert.equal(result.failed.length, 0);
    assert.equal(result.unrestricted.length, 4);
    assert.match(logs.join("\n"), /not limited to reading/);
  });
  it("a lens that fails is reported, not hidden", async () => {
    const { result } = await lenses(async (_, o) => (o.label === "lens:tests" ? null : fine));
    assert.deepEqual(result.failed, ["tests"]);
  });
});
