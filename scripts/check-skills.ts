// Skill linter (SKILL_ARCHITECTURE_AND_CATALOG §11). Run: node scripts/check-skills.ts

import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { AGENTS, AUTO_START, COMMAND_ONLY, DISCIPLINE, METHODOLOGY, READS_UNTRUSTED } from "./lib/catalog.ts";
import { estimateTokens, parseFrontmatter, yamlProblems } from "./lib/frontmatter.ts";

const ROOT = "plugins/codeneym";
const SKILLS = join(ROOT, "skills");
const errors: string[] = [];
const err = (m: string) => errors.push(m);

const ALLOWED_KEYS = new Set([
  "name",
  "description",
  "when_to_use",
  "argument-hint",
  "arguments",
  "disable-model-invocation",
  "allowed-tools",
  "license",
  "compatibility",
  "metadata",
]);
const RESERVED = new Set(["ship", "ship-local", "steward"]);
const FORBIDDEN = [/EXTREMELY[_ ]IMPORTANT/i, /1% chance/i, /ABSOLUTELY MUST/, /YOU MUST/, /\bNEVER EVER\b/];
const METHODOLOGY_SECTIONS = [
  "When to use",
  "Inputs and preconditions",
  "Track behaviour",
  "Procedure",
  "Output contract",
  "Evidence and stop conditions",
  "Failure and recovery",
];
const COMMAND_SECTIONS = ["Procedure", "Output contract"];
const EVAL_NAME_RE = /(pressure|eval|scenario|test-case|prompt)/i;

const dirs = existsSync(SKILLS)
  ? readdirSync(SKILLS).filter((d) => statSync(join(SKILLS, d)).isDirectory())
  : [];
const expected = [...METHODOLOGY, ...COMMAND_ONLY];
for (const name of expected) if (!dirs.includes(name)) err(`missing skill ${name}`);
for (const d of dirs) if (!expected.includes(d)) err(`skill ${d} is not in the approved catalog`);

function headings(body: string): string[] {
  const out: string[] = [];
  let fence = false;
  for (const line of body.split("\n")) {
    if (/^\s*```/.test(line)) fence = !fence;
    if (!fence) {
      const m = /^## (.+?)\s*$/.exec(line);
      if (m) out.push(m[1]!);
    }
  }
  return out;
}

// Every shipped Markdown file and eval case, not only skills: other tools read them as strict YAML.
for (const root of ["plugins", "evals/cases"])
  for (const f of readdirSync(root, { recursive: true, encoding: "utf8" }))
    if (f.endsWith(".md"))
      for (const e of yamlProblems(readFileSync(join(root, f), "utf8")))
        err(`${join(root, f).replaceAll("\\", "/")}: ${e}`);

for (const d of dirs) {
  const file = join(SKILLS, d, "SKILL.md");
  if (!existsSync(file)) {
    err(`${d}: SKILL.md missing`);
    continue;
  }
  const text = readFileSync(file, "utf8");
  const fm = parseFrontmatter(text);
  const where = `skills/${d}/SKILL.md`;
  if (!fm.hasFrontmatter) err(`${where}: no frontmatter`);
  for (const e of fm.errors) err(`${where}: ${e}`);
  for (const k of Object.keys(fm.data))
    if (!ALLOWED_KEYS.has(k))
      err(`${where}: frontmatter key ${k} not allowed (hooks/shell/context/model are never used)`);
  if (fm.data.name !== d) err(`${where}: name must equal directory (${d})`);
  if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(d) || d.length > 64 || RESERVED.has(d))
    err(`${where}: invalid or reserved name`);
  const desc = typeof fm.data.description === "string" ? fm.data.description : "";
  const wtu = typeof fm.data.when_to_use === "string" ? fm.data.when_to_use : "";
  const isCommand = COMMAND_ONLY.includes(d);
  if (!desc) err(`${where}: description required`);
  if (!AUTO_START.includes(d)) {
    if (fm.data["disable-model-invocation"] !== true)
      err(
        `${where}: only ${AUTO_START.join(" and ")} start by themselves; set disable-model-invocation: true`,
      );
    if (desc.length + wtu.length > 1536) err(`${where}: description + when_to_use over 1,536 chars`);
  } else {
    if ("disable-model-invocation" in fm.data) err(`${where}: must be able to start by itself`);
    if (desc.length > 200) err(`${where}: description ${desc.length} chars > 200`);
    if (wtu.length > 200) err(`${where}: when_to_use ${wtu.length} chars > 200`);
    if (/^\s*(1\.|first,|step 1)/i.test(desc)) err(`${where}: description must state triggers, not steps`);
    if (!/^Use (when|before|for|to)\b/.test(desc))
      err(`${where}: description should start with "Use when/before/for/to" (trigger-only)`);
  }
  if (fm.data.license !== "MIT") err(`${where}: license: MIT expected`);
  const meta = fm.data.metadata as Record<string, unknown> | undefined;
  if (!meta || typeof meta !== "object" || !meta.category || !meta.phase || !meta.since)
    err(`${where}: metadata needs category, phase, since`);

  const body = fm.body;
  if (!/^# \S/.test(body.trimStart())) err(`${where}: body must start with "# Title"`);
  const hs = headings(body);
  const required = isCommand ? COMMAND_SECTIONS : METHODOLOGY_SECTIONS;
  let last = -1;
  for (const s of required) {
    const idx = hs.indexOf(s);
    if (idx < 0) err(`${where}: missing section "## ${s}"`);
    else if (idx < last) err(`${where}: section "## ${s}" out of order`);
    else last = idx;
  }
  if (DISCIPLINE.includes(d) && !hs.includes("Rationalisations and reality"))
    err(`${where}: discipline skill needs "## Rationalisations and reality"`);
  if (READS_UNTRUSTED.includes(d) && !/references\/untrusted-content\.md/.test(body))
    err(`${where}: must point to references/untrusted-content.md`);
  if (!isCommand && !hs.includes("Related")) err(`${where}: missing "## Related"`);

  const tokens = estimateTokens(body);
  if (tokens > 5000) err(`${where}: ~${tokens} tokens > 5,000`);
  for (const f of FORBIDDEN) if (f.test(text)) err(`${where}: forbidden phrase ${f}`);
  if (/!`/.test(body) || /^```!/m.test(body)) err(`${where}: shell injection (!\`) is not allowed`);
  if (/(?<![A-Za-z{[])\$\d/.test(body))
    err(`${where}: "$<digit>" is substituted by Claude Code; use $ARGUMENTS (DELTAS.md)`);

  // links into shared material
  for (const m of body.matchAll(/\$\{CLAUDE_PLUGIN_ROOT\}\/([A-Za-z0-9_./-]+)/g)) {
    const target = m[1]!.replace(/[.,;:)]+$/, "");
    if (!existsSync(join(ROOT, target))) err(`${where}: link ${target} does not exist`);
  }
  for (const m of body.matchAll(/\(\s*(references\/[A-Za-z0-9_.-]+\.md)\s*\)/g)) {
    if (!existsSync(join(SKILLS, d, m[1]!))) err(`${where}: local reference ${m[1]} missing`);
  }
  // Claude can't start most skills, so whoever names one has to say how to use it.
  const named = expected.filter((n) => n !== d && !AUTO_START.includes(n) && body.includes(`\`${n}\``));
  if (
    named.length &&
    !body.includes("/skills/<name>/SKILL.md") &&
    !["help", "status", "doctor", "setup"].includes(d)
  )
    err(`${where}: names ${named.join(", ")} without saying how to use a skill Claude can't start`);
  // cross-skill / agent references
  for (const m of body.matchAll(/(?:\/codeneym:|codeneym:)([a-z-]+)/g)) {
    const n = m[1]!;
    if (!expected.includes(n) && !AGENTS.includes(n) && n !== "review-lenses")
      err(`${where}: references unknown skill/agent codeneym:${n}`);
  }
  // no eval/pressure material shipped inside skills
  for (const f of readdirSync(join(SKILLS, d), { recursive: true }) as string[]) {
    if (f !== "SKILL.md" && EVAL_NAME_RE.test(f))
      err(`skills/${d}/${f}: eval or pressure material must live in evals/, not skills/`);
    if (f.endsWith(".md") && f.startsWith("references")) {
      const t = estimateTokens(readFileSync(join(SKILLS, d, f), "utf8"));
      if (t > 3000) err(`skills/${d}/${f}: ~${t} tokens > 3,000`);
    }
  }
  // eval coverage for methodology skills
  if (!isCommand) {
    const casesDir = join("evals", "cases", d);
    const cases = existsSync(casesDir) ? readdirSync(casesDir) : [];
    const fires = cases.filter((c) => c.startsWith("fires-")).length;
    const quiet = cases.filter((c) => c.startsWith("quiet-")).length;
    const beh = cases.filter((c) => c.startsWith("behaviour-")).length;
    if (fires < 3 || quiet < 2 || beh < 1)
      err(`evals/cases/${d}: needs ≥3 fires-*, ≥2 quiet-*, ≥1 behaviour-* (has ${fires}/${quiet}/${beh})`);
  }
}

if (errors.length) {
  console.error(`check-skills: ${errors.length} error(s)\n  ${errors.join("\n  ")}`);
  process.exitCode = 1;
} else console.log(`check-skills: OK (${dirs.length} skills)`);
