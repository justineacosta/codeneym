import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { describe, expect, it } from "vitest";
import { checkPromptCopies } from "../check-prompt-copies.ts";
import { checkDescriptionLength, checkSkillSize } from "../check-skill-size.ts";
import { parseSkill } from "../lib/frontmatter.ts";
import { estimateTokens, listingCost } from "../lib/tokens.ts";

function write(root: string, rel: string, text: string): string {
  const p = join(root, rel);
  mkdirSync(dirname(p), { recursive: true });
  writeFileSync(p, text);
  return p;
}

const skill = (fm: string, body = "Body.") => `---\n${fm}\n---\n\n${body}\n`;

describe("estimateTokens", () => {
  it("is ceil(chars / 4)", () => expect(estimateTokens("abcde")).toBe(2));
});

describe("checkSkillSize", () => {
  it("flags a skill over 5,000 tokens", () => {
    const root = mkdtempSync(join(tmpdir(), "cn-skill-"));
    const p = write(root, "s/SKILL.md", skill("name: s\ndescription: d", "x".repeat(20_001)));
    expect(checkSkillSize(p).map((v) => v.rule)).toEqual(["skill-max-tokens"]);
  });
  it("flags dev files inside a skill folder", () => {
    const root = mkdtempSync(join(tmpdir(), "cn-skill-"));
    const p = write(root, "s/SKILL.md", skill("name: s\ndescription: d"));
    write(root, "s/helper.test.ts", "");
    expect(checkSkillSize(p).map((v) => v.rule)).toEqual(["skill-no-dev-files"]);
  });
});

describe("listingCost", () => {
  it("counts auto and bg skills but not user-only skills", () => {
    const root = mkdtempSync(join(tmpdir(), "cn-skill-"));
    const user = parseSkill(
      write(
        root,
        "u/SKILL.md",
        skill("name: u\ndescription: user only\ndisable-model-invocation: true"),
      ),
    );
    const bg = parseSkill(
      write(root, "b/SKILL.md", skill("name: b\ndescription: background\nuser-invocable: false")),
    );
    expect(listingCost([user])).toBe(0);
    expect(listingCost([bg])).toBeGreaterThan(0);
  });
});

describe("checkDescriptionLength", () => {
  it("flags description + when_to_use over 180 characters", () => {
    const root = mkdtempSync(join(tmpdir(), "cn-skill-"));
    const s = parseSkill(
      write(
        root,
        "s/SKILL.md",
        skill(`name: s\ndescription: ${"d".repeat(150)}\nwhen_to_use: ${"w".repeat(31)}`),
      ),
    );
    expect(checkDescriptionLength(s).map((v) => v.rule)).toEqual(["skill-description-length"]);
  });
});

describe("checkPromptCopies", () => {
  it("passes when the copy matches and flags drift", () => {
    const root = mkdtempSync(join(tmpdir(), "cn-prompts-"));
    write(root, "packages/prompts/src/router.md", "Check skills first.\n");
    const target = write(
      root,
      "plugins/p/skills/x/SKILL.md",
      "a\n<!-- prompt:router -->\nCheck skills first.\n<!-- /prompt:router -->\nb\n",
    );
    const manifest = {
      copies: [
        {
          source: "packages/prompts/src/router.md",
          target: "plugins/p/skills/x/SKILL.md",
          section: "router",
        },
      ],
    };
    expect(checkPromptCopies(root, manifest)).toEqual([]);
    writeFileSync(
      target,
      "a\n<!-- prompt:router -->\nCheck skills LATER.\n<!-- /prompt:router -->\n",
    );
    expect(checkPromptCopies(root, manifest).map((v) => v.rule)).toEqual(["prompt-copy-drift"]);
  });
});
