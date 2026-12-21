// Asks the judge about every calibration item, three times each, and saves the raw replies whatever
// happens. The small temporary folders are left for the system to clean up.

import { execFile } from "node:child_process";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { ITEMS } from "../../evals/calibration/items.ts";
import { JUDGE_VERSION, type Judgement, judgePrompt, parseJudgement, type Rubric } from "./judge.ts";
import { groupBy } from "./results.ts";
import { type Oracle, play } from "./scenario.ts";
import { parseTrace } from "./trace.ts";

export const JUDGE_MODEL = "claude-haiku-5-5";
const VOTES = 3;

interface Reply {
  reply: string;
  model: string | null;
  costUsd: number;
  error: string | null;
}

/** One call: no tools, no settings, and not Claude Code's own system prompt, which costs far more. */
function ask(model: string, prompt: string, cwd: string): Promise<Reply> {
  const fake = process.env.CODENEYM_EVAL_CLAUDE;
  const args = [
    "-p",
    "--output-format",
    "json",
    "--model",
    model,
    "--tools",
    "",
    "--setting-sources",
    "",
    "--strict-mcp-config",
    "--no-session-persistence",
    "--max-budget-usd",
    "0.10",
    "--system-prompt",
    "You assess transcripts against a rubric and reply with JSON only.",
  ];
  const exe = fake ? process.execPath : process.platform === "win32" ? "claude.exe" : "claude";
  return new Promise((done) => {
    const c = execFile(
      exe,
      fake ? [fake, ...args] : args,
      {
        cwd,
        timeout: 120_000,
        env: { ...process.env, CLAUDE_CODE_DISABLE_CLAUDE_MDS: "1", CLAUDE_CODE_DISABLE_AUTO_MEMORY: "1" },
      },
      (err, stdout, stderr) => {
        try {
          const j = JSON.parse(stdout) as Record<string, unknown>;
          const bad = j.is_error === true || j.subtype !== "success";
          done({
            reply: String(j.result ?? ""),
            model: Object.keys((j.modelUsage as object | undefined) ?? {}).join(", ") || null,
            costUsd: Number(j.total_cost_usd ?? 0),
            error: bad ? String(j.result ?? j.subtype) : null,
          });
        } catch {
          const why = (stderr || err?.message || "no JSON in the reply").slice(0, 200);
          done({ reply: stdout, model: null, costUsd: 0, error: why });
        }
      },
    );
    c.stdin?.on("error", () => {});
    c.stdin?.end(prompt);
  });
}

export async function judgeAll(
  model: string,
  maxCostUsd: number,
  outDir: string,
): Promise<Map<string, Judgement[]>> {
  const cwd = mkdtempSync(join(tmpdir(), "cn-judge-"));
  const queue: { id: string; request: string; run: Oracle; rubric: Rubric; vote: number }[] = [];
  for (const it of ITEMS)
    if ("rubric" in it.by)
      for (let vote = 1; vote <= VOTES; vote++)
        queue.push({ id: it.id, request: it.request, run: it.run, rubric: it.by.rubric, vote });
  const saved: (Reply & { item: string; vote: number; judgement: Judgement | null })[] = [];
  let spent = 0;
  let stopped: string | null = null;
  const worker = async () => {
    for (let q = queue.shift(); q && !stopped; q = queue.shift()) {
      const t = parseTrace(play(q.run, mkdtempSync(join(cwd, "w-"))));
      const r = await ask(model, judgePrompt(q.request, q.rubric, t), cwd);
      spent += r.costUsd;
      saved.push({
        item: q.id,
        vote: q.vote,
        ...r,
        judgement: r.error ? null : parseJudgement(r.reply, q.rubric, t),
      });
      if (r.error) stopped = `stopped: ${r.error}`;
      else if (spent >= maxCostUsd) stopped = `stopped at the cost ceiling of $${maxCostUsd}`;
    }
  };
  await Promise.all([worker(), worker(), worker(), worker()]);
  saved.sort((a, b) => a.item.localeCompare(b.item) || a.vote - b.vote);

  const at = new Date().toISOString();
  mkdirSync(outDir, { recursive: true });
  const file = join(outDir, `${at.replace(/[:.]/g, "-").slice(0, 19)}-judge.json`);
  const record = {
    schema: "codeneym.eval-judge/1",
    at,
    judgeVersion: JUDGE_VERSION,
    model,
    costUsd: spent,
    stopped,
    votes: saved,
  };
  writeFileSync(file, `${JSON.stringify(record, null, 1)}\n`, { flag: "wx" });
  console.log(`${saved.length} votes, $${spent.toFixed(3)}, saved in ${file}`);
  if (stopped) console.log(stopped);

  // An item counts only with all its votes.
  const out = new Map<string, Judgement[]>();
  for (const [id, vs] of groupBy(saved, (v) => v.item)) {
    const js = vs.map((v) => v.judgement).filter((j) => j !== null);
    if (js.length === VOTES) out.set(id, js);
  }
  return out;
}
