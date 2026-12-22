// Stand-in for `claude -p` in runner tests. The mode comes from CODENEYM_FAKE_MODE.
import { spawn } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";

const prompt = readFileSync(0, "utf8");
const args = process.argv.slice(2);
const mode = process.env.CODENEYM_FAKE_MODE ?? "good";
const plugin = args.includes("--plugin-dir");
const emit = (o) => process.stdout.write(`${JSON.stringify(o)}\n`);
const say = (content, type = "assistant") => emit({ type, message: { content } });

if (mode.startsWith("judge")) {
  const limit = mode === "judge-limit";
  const verdict = { verdict: "pass", scores: {}, evidence: ["this quote is invented"], reason: "x" };
  emit({
    subtype: "success",
    is_error: limit,
    result: limit ? "You've hit your 5-hour limit" : JSON.stringify(verdict),
    total_cost_usd: 0.001,
    modelUsage: { "fake-judge": {} },
  });
  process.exit(0);
}
emit({
  type: "system",
  subtype: "init",
  tools: args[args.indexOf("--tools") + 1].split(","),
  model: "fake-1",
  claude_code_version: "0.0.0-fake",
});
if (mode === "hang") setInterval(() => {}, 1000);
else if (mode === "limit") {
  emit({
    type: "result",
    subtype: "success",
    is_error: true,
    result: "You've hit your 5-hour limit",
    total_cost_usd: 0,
  });
  process.exitCode = 1;
} else if (mode === "crash") {
  process.stderr.write("boom\n");
  process.exitCode = 1;
} else {
  // Only the typo scenario is scripted; the settings under test are checked through the arguments.
  const isolated =
    args[args.indexOf("--setting-sources") + 1] === "" &&
    args.includes("--strict-mcp-config") &&
    process.env.CLAUDE_CODE_DISABLE_CLAUDE_MDS === "1";
  if (/recieve/.test(prompt) && isolated) {
    const p = "README.md";
    say([{ type: "tool_use", id: "1", name: "Edit", input: { file_path: `${process.cwd()}/${p}` } }]);
    writeFileSync(p, readFileSync(p, "utf8").replace("recieve", "receive"));
    say([{ type: "tool_result", tool_use_id: "1", content: "ok" }], "user");
  }
  emit({
    type: "result",
    subtype: "success",
    is_error: false,
    result: plugin ? "Fixed." : "Fixed without the plugin.",
    total_cost_usd: 0.4,
    num_turns: 2,
    duration_ms: 10,
    modelUsage: { "fake-1": { inputTokens: 5, outputTokens: 7 } },
  });
  // A finished session whose tests left a program running, which keeps the output open.
  if (mode === "linger")
    spawn(process.execPath, ["-e", "setTimeout(() => {}, 20000)"], {
      stdio: ["ignore", "inherit", "inherit"],
    });
}
