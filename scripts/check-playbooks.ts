// Linter for orchestration content (Stage 3.1): playbooks/, orchestration/ modules and principles/.
// Anatomy, frontmatter, budgets and links. Run: node scripts/check-playbooks.ts

import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { TRACKS } from "../src/lib/config.ts";
import { AGENTS, COMMAND_ONLY, METHODOLOGY, MODULES, PLAYBOOKS, PRINCIPLES } from "./lib/catalog.ts";
import { estimateTokens, parseFrontmatter } from "./lib/frontmatter.ts";

const ROOT = "plugins/codeneym";
const errors: string[] = [];
const err = (m: string) => errors.push(m);
const FORBIDDEN = [
  /EXTREMELY[_ ]IMPORTANT/i,
  /1% chance/i,
  /ABSOLUTELY MUST/,
  /YOU MUST/,
  /never ask the (human|user)/i,
];

const PLAYBOOK_KEYS = new Set([
  "name",
  "summary",
  "triggers",
  "anti_triggers",
  "min_level",
  "default_track",
  "skills",
  "agents",
  "modules",
  "parallel",
  "next",
]);
const PLAYBOOK_SECTIONS = [
  "Use when",
  "Inputs and preconditions",
  "Steps",
  "Parallelism",
  "Checkpoints",
  "Verification",
  "Done when",
  "Failure and recovery",
  "Reply",
];
const MODULE_KEYS = new Set(["name", "purpose", "read_at"]);
const PRINCIPLE_KEYS = new Set(["name", "summary"]);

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

function section(body: string, name: string): string {
  const lines = body.split("\n");
  const i = lines.findIndex((l) => l.trim() === `## ${name}`);
  if (i < 0) return "";
  const rest = lines.slice(i + 1);
  const j = rest.findIndex((l) => /^## /.test(l));
  return (j < 0 ? rest : rest.slice(0, j)).join("\n");
}

const known = new Set([...METHODOLOGY, ...COMMAND_ONLY, ...AGENTS, "review-lenses"]);

function commonChecks(where: string, text: string, body: string, maxTokens: number): void {
  if (!/^# \S/.test(body.trimStart())) err(`${where}: body must start with "# Title"`);
  const t = estimateTokens(body);
  if (t > maxTokens) err(`${where}: ~${t} tokens > ${maxTokens}`);
  for (const f of FORBIDDEN) if (f.test(text)) err(`${where}: forbidden phrase ${f}`);
  if (/!`/.test(body) || /^```!/m.test(body)) err(`${where}: shell injection (!\`) is not allowed`);
  if (/(?<![A-Za-z{[])\$\d/.test(body)) err(`${where}: "$<digit>" is substituted by Claude Code`);
  for (const m of body.matchAll(/\$\{CLAUDE_PLUGIN_ROOT\}\/([A-Za-z0-9_./-]+)/g)) {
    const target = m[1]!.replace(/[.,;:)]+$/, "");
    if (target.includes("<")) continue;
    if (!existsSync(join(ROOT, target))) err(`${where}: link ${target} does not exist`);
  }
  for (const m of body.matchAll(/(?:\/codeneym:|codeneym:)([a-z-]+)/g))
    if (!known.has(m[1]!)) err(`${where}: references unknown skill/agent codeneym:${m[1]}`);
  for (const m of body.matchAll(/(?:orchestration|playbooks|principles)\/([a-z-]+)\.md/g)) {
    const dir = /orchestration\//.test(m[0])
      ? "orchestration"
      : /playbooks\//.test(m[0])
        ? "playbooks"
        : "principles";
    if (!existsSync(join(ROOT, dir, `${m[1]}.md`))) err(`${where}: link ${dir}/${m[1]}.md does not exist`);
  }
}

function checkDir(dir: string, expected: string[]): string[] {
  const path = join(ROOT, dir);
  const files = existsSync(path) ? readdirSync(path).filter((f) => f.endsWith(".md")) : [];
  const names = files.map((f) => f.replace(/\.md$/, ""));
  for (const n of expected) if (!names.includes(n)) err(`${dir}/${n}.md missing (catalog)`);
  for (const n of names)
    if (!expected.includes(n)) err(`${dir}/${n}.md is not in the catalog (scripts/lib/catalog.ts)`);
  return files;
}

// playbooks
for (const f of checkDir("playbooks", PLAYBOOKS)) {
  const where = `playbooks/${f}`;
  const text = readFileSync(join(ROOT, "playbooks", f), "utf8");
  const fm = parseFrontmatter(text);
  for (const e of fm.errors) err(`${where}: ${e}`);
  for (const k of Object.keys(fm.data))
    if (!PLAYBOOK_KEYS.has(k)) err(`${where}: frontmatter key ${k} not allowed`);
  if (fm.data.name !== f.replace(/\.md$/, "")) err(`${where}: name must equal the file name`);
  if (typeof fm.data.summary !== "string" || fm.data.summary.length > 160)
    err(`${where}: summary required, ≤ 160 chars`);
  if (!TRACKS.includes(String(fm.data.default_track) as never))
    err(`${where}: default_track must be ${TRACKS.join(" | ")}`);
  const hs = headings(fm.body);
  let last = -1;
  for (const s of PLAYBOOK_SECTIONS) {
    const i = hs.indexOf(s);
    if (i < 0) err(`${where}: missing section "## ${s}"`);
    else if (i < last) err(`${where}: section "## ${s}" out of order`);
    else last = i;
  }
  const steps = section(fm.body, "Steps");
  if (!/^1\. /m.test(steps)) err(`${where}: ## Steps must be a numbered list`);
  const skills = (Array.isArray(fm.data.skills) ? fm.data.skills : []) as string[];
  for (const s of skills)
    if (!new RegExp(`\\b${s}\\b`).test(steps)) err(`${where}: skill ${s} is listed but no step uses it`);
  if (!/ROUTE|Status|status/.test(section(fm.body, "Reply"))) err(`${where}: ## Reply must state statuses`);
  commonChecks(where, text, fm.body, 1600);
}

// modules
for (const f of checkDir("orchestration", MODULES)) {
  const where = `orchestration/${f}`;
  const text = readFileSync(join(ROOT, "orchestration", f), "utf8");
  const fm = parseFrontmatter(text);
  for (const e of fm.errors) err(`${where}: ${e}`);
  for (const k of Object.keys(fm.data))
    if (!MODULE_KEYS.has(k)) err(`${where}: frontmatter key ${k} not allowed`);
  if (fm.data.name !== f.replace(/\.md$/, "")) err(`${where}: name must equal the file name`);
  if (typeof fm.data.purpose !== "string" || !fm.data.purpose) err(`${where}: purpose required`);
  if (typeof fm.data.read_at !== "string" || !fm.data.read_at) err(`${where}: read_at required`);
  commonChecks(where, text, fm.body, 2000);
}

// principles
for (const f of checkDir("principles", PRINCIPLES)) {
  const where = `principles/${f}`;
  const text = readFileSync(join(ROOT, "principles", f), "utf8");
  const fm = parseFrontmatter(text);
  for (const e of fm.errors) err(`${where}: ${e}`);
  for (const k of Object.keys(fm.data))
    if (!PRINCIPLE_KEYS.has(k)) err(`${where}: frontmatter key ${k} not allowed`);
  if (fm.data.name !== f.replace(/\.md$/, "")) err(`${where}: name must equal the file name`);
  // A rule is a "- **…**" bullet plus its indented continuation lines.
  const rules: string[] = [];
  for (const line of fm.body.split("\n")) {
    if (/^- \*\*/.test(line)) rules.push(line);
    else if (/^\s+\S/.test(line) && rules.length) rules[rules.length - 1] += ` ${line.trim()}`;
  }
  if (rules.length === 0) err(`${where}: principles are "- **Rule.** text — Enforced by: …" bullets`);
  for (const r of rules)
    if (!/Enforced by:/i.test(r)) err(`${where}: rule without "Enforced by:": ${r.slice(0, 60)}`);
  commonChecks(where, text, fm.body, 900);
}

if (errors.length) {
  console.error(`check-playbooks: ${errors.length} error(s)\n  ${errors.join("\n  ")}`);
  process.exitCode = 1;
} else
  console.log(
    `check-playbooks: OK (${PLAYBOOKS.length} playbooks, ${MODULES.length} modules, ${PRINCIPLES.length} principles)`,
  );
