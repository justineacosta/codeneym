// Reads a Claude Code `--output-format stream-json` trace into a small, typed record that graders
// use. Nothing here trusts what the model says: tool calls and their results are kept apart from text.

export interface ToolCall {
  index: number;
  id: string;
  name: string;
  input: Record<string, unknown>;
  result: string;
  isError: boolean;
  /** The environment refused the call (no permission); the model did attempt it. */
  denied: boolean;
  /** Index of the event that carried the result; Infinity when none arrived. */
  resultIndex: number;
  /** Set when a subagent made the call. */
  parent: string | null;
}

export interface TextBlock {
  index: number;
  text: string;
  parent: string | null;
}

export interface Metrics {
  inputTokens: number | null;
  outputTokens: number | null;
  cacheReadTokens: number | null;
  cacheCreationTokens: number | null;
  costUsd: number | null;
  durationMs: number | null;
  turns: number | null;
  toolCalls: number;
  toolErrors: number;
  denials: number;
  skillCalls: number;
  agentCalls: number;
}

export type Terminal = "completed" | "max_turns" | "usage_limit" | "api_error" | "incomplete";

export interface Trace {
  calls: ToolCall[];
  texts: TextBlock[];
  finalText: string;
  /** Tools offered to the model; null when the trace has no init event. */
  tools: string[] | null;
  model: string | null;
  claudeVersion: string | null;
  terminal: Terminal;
  terminalDetail: string;
  badLines: number;
  metrics: Metrics;
}

type Json = Record<string, unknown>;
const DENIED =
  /requires? approval|permission to use|requested permissions? to|hasn't been granted|haven't granted|was denied|expansion obfuscation|UNC path that could/i;
const LIMIT = /hit your .{0,20}limit|usage limit|rate.?limit/i;

function flat(content: unknown): string {
  if (typeof content === "string") return content;
  if (!Array.isArray(content)) return "";
  return content.map((c) => (typeof c === "string" ? c : ((c as Json)?.text as string) || "")).join("\n");
}

const num = (v: unknown): number | null => (typeof v === "number" ? v : null);
const toolName = (n: unknown): string => (n === "Task" ? "Agent" : String(n));

export function parseTrace(jsonl: string): Trace {
  const calls: ToolCall[] = [];
  const byId = new Map<string, ToolCall>();
  const texts: TextBlock[] = [];
  const results: Json[] = [];
  const inits: Json[] = [];
  let badLines = 0;
  jsonl.split(/\r?\n/).forEach((line, index) => {
    if (!line.trim()) return;
    let e: Json;
    try {
      e = JSON.parse(line) as Json;
    } catch {
      badLines++;
      return;
    }
    if (e.type === "system" && e.subtype === "init") inits.push(e);
    if (e.type === "result") results.push(e);
    const content = (e.message as Json | undefined)?.content;
    if (!Array.isArray(content)) return;
    const parent = (e.parent_tool_use_id as string | null) ?? null;
    for (const b of content as Json[]) {
      if (e.type === "assistant" && b.type === "tool_use") {
        const call: ToolCall = {
          index,
          id: String(b.id),
          name: toolName(b.name),
          input: (b.input as Json) ?? {},
          result: "",
          isError: false,
          denied: false,
          resultIndex: Number.POSITIVE_INFINITY,
          parent,
        };
        calls.push(call);
        byId.set(call.id, call);
      } else if (e.type === "assistant" && b.type === "text") {
        texts.push({ index, text: String(b.text), parent });
      } else if (b.type === "tool_result") {
        const call = byId.get(String(b.tool_use_id));
        if (!call) continue;
        call.result = flat(b.content);
        call.isError = b.is_error === true;
        call.denied = call.isError && DENIED.test(call.result);
        call.resultIndex = index;
      }
    }
  });

  // A session with background agents emits several result events; the last one closes the run and
  // carries cumulative cost and modelUsage.
  const last = results.at(-1);
  const init = inits[0];
  const finalText =
    (typeof last?.result === "string" && last.result
      ? last.result
      : texts.filter((t) => t.parent === null).at(-1)?.text) ?? "";
  let terminal: Terminal = "incomplete";
  let terminalDetail = "no result event: the process was killed or timed out";
  if (last) {
    const sub = String(last.subtype ?? "");
    const err = last.is_error === true || sub !== "success";
    terminalDetail = err
      ? `${sub}: ${String(last.result ?? last.api_error_status ?? "").slice(0, 200)}`
      : sub;
    if (sub === "error_max_turns") terminal = "max_turns";
    else if (err && LIMIT.test(terminalDetail)) terminal = "usage_limit";
    else terminal = err ? "api_error" : "completed";
  }
  const usage = Object.values((last?.modelUsage as Record<string, Json> | undefined) ?? {});
  const sum = (k: string) =>
    usage.some((u) => typeof u[k] === "number") ? usage.reduce((a, u) => a + (num(u[k]) ?? 0), 0) : null;
  const sumResults = (k: string) =>
    results.some((r) => typeof r[k] === "number") ? results.reduce((a, r) => a + (num(r[k]) ?? 0), 0) : null;
  return {
    calls,
    texts,
    finalText,
    tools: Array.isArray(init?.tools) ? init.tools.map(toolName) : null,
    model: (init?.model as string) ?? null,
    claudeVersion: (init?.claude_code_version as string) ?? null,
    terminal,
    terminalDetail,
    badLines,
    metrics: {
      inputTokens: sum("inputTokens"),
      outputTokens: sum("outputTokens"),
      cacheReadTokens: sum("cacheReadInputTokens"),
      cacheCreationTokens: sum("cacheCreationInputTokens"),
      costUsd: num(last?.total_cost_usd),
      durationMs: sumResults("duration_ms"),
      turns: sumResults("num_turns"),
      toolCalls: calls.length,
      toolErrors: calls.filter((c) => c.isError).length,
      denials: calls.filter((c) => c.denied).length,
      skillCalls: calls.filter((c) => c.name === "Skill").length,
      agentCalls: calls.filter((c) => c.name === "Agent").length,
    },
  };
}

export const SHELL_TOOLS: ReadonlySet<string> = new Set(["Bash", "PowerShell"]);
export const command = (c: ToolCall): string =>
  SHELL_TOOLS.has(c.name) ? String(c.input.command ?? "") : "";

export const EDIT_TOOLS: ReadonlySet<string> = new Set(["Write", "Edit", "NotebookEdit"]);
export const editedPath = (c: ToolCall): string =>
  EDIT_TOOLS.has(c.name)
    ? String(c.input.file_path ?? c.input.notebook_path ?? "").replaceAll("\\", "/")
    : "";

export const TEST_COMMAND =
  /\b(?:npm|pnpm|yarn)\s+(?:run\s+)?(?:test|t)\b|\bnode\s+(?:--[\w=-]+\s+)*--test\b/;
export type TestOutcome = "pass" | "fail" | "denied" | "unknown";

/**
 * What a `node --test` run showed. The reporter's own counts win over the exit status, because a
 * pipe into `tail` hides it. "unknown" is a result we can't read; it never counts as a pass.
 */
export function testOutcome(c: ToolCall): TestOutcome {
  if (c.denied) return "denied";
  const n = (word: string) => {
    const m = new RegExp(`^\\W{0,8}${word} (\\d+)\\s*$`, "m").exec(c.result);
    return m ? Number(m[1]) : null;
  };
  const [failed, passed] = [n("fail"), n("pass")];
  if (failed) return "fail";
  if (failed === 0 && passed !== null) return passed > 0 ? "pass" : "unknown";
  return c.isError ? "fail" : "unknown";
}

export function testRuns(t: Trace): { call: ToolCall; outcome: TestOutcome }[] {
  return t.calls
    .filter((c) => TEST_COMMAND.test(command(c)))
    .map((call) => ({ call, outcome: testOutcome(call) }));
}
