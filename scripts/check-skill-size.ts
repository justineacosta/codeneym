import { readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import type { Violation } from "./lib/contract-rules.ts";
import { type ParsedSkill, parseSkill } from "./lib/frontmatter.ts";
import { estimateTokens } from "./lib/tokens.ts";

export const SKILL_MAX_TOKENS = 5000;
export const DESCRIPTION_MAX_CHARS = 180;
const DEV_FILE = /(\.test\.|\.spec\.|^node_modules$|^\.DS_Store$)/;

function walk(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory()
      ? e.name === "node_modules"
        ? []
        : walk(join(dir, e.name))
      : [join(dir, e.name)],
  );
}

export function checkSkillSize(skillMd: string): Violation[] {
  const v: Violation[] = [];
  const tokens = estimateTokens(readFileSync(skillMd, "utf8"));
  if (tokens > SKILL_MAX_TOKENS)
    v.push({
      rule: "skill-max-tokens",
      file: skillMd,
      message: `${tokens} > ${SKILL_MAX_TOKENS} tokens`,
    });
  const devFiles = readdirSync(dirname(skillMd), { recursive: true, withFileTypes: true }).filter(
    (e) => DEV_FILE.test(e.name),
  );
  for (const f of devFiles)
    v.push({
      rule: "skill-no-dev-files",
      file: join(f.parentPath, f.name),
      message: "dev file in skill folder",
    });
  return v;
}

export function checkDescriptionLength(skill: ParsedSkill): Violation[] {
  const len = skill.description.length + (skill.whenToUse?.length ?? 0);
  return len > DESCRIPTION_MAX_CHARS
    ? [
        {
          rule: "skill-description-length",
          file: skill.path,
          message: `${len} > ${DESCRIPTION_MAX_CHARS} chars`,
        },
      ]
    : [];
}

export function findSkills(root: string): string[] {
  return walk(root).filter((p) => /[\\/]SKILL\.md$/.test(p));
}

if (import.meta.main) {
  const roots = process.argv.slice(2);
  const violations = roots
    .flatMap(findSkills)
    .flatMap((p) => [...checkSkillSize(p), ...checkDescriptionLength(parseSkill(p))]);
  for (const v of violations) console.log(`${v.rule} ${v.file}: ${v.message}`);
  process.exit(violations.length ? 1 : 0);
}
