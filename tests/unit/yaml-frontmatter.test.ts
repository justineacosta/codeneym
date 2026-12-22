// Our own frontmatter parser is more lenient than YAML. Editors and other tools aren't, so shipped
// frontmatter must be valid YAML too.

import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { yamlProblems } from "../../scripts/lib/frontmatter.ts";

const fm = (line: string) => `---\nname: x\n${line}\n---\n\n# Body: free text\n`;

describe("frontmatter is valid YAML", () => {
  for (const line of [
    "description: Use when a test fails: find the cause",
    "description: ends with a colon:",
    "description: a comment # cuts this off",
    "description: `code` first",
    "metadata:\n  note: one: two",
  ])
    it(`refuses ${JSON.stringify(line)}`, () => assert.equal(yamlProblems(fm(line)).length, 1));
  for (const line of [
    "description: Use when a test fails; find the cause",
    'description: "Use when a test fails: find the cause"',
    "description: see https://example.invalid/a#b and C#",
    "description: >\n  folded: text # is fine",
    'argument-hint: "[a | b: c]"',
    "tags: [a, b]",
    "description: x\r",
  ])
    it(`accepts ${JSON.stringify(line)}`, () => assert.deepEqual(yamlProblems(fm(line)), []));
  it("ignores files without frontmatter", () => assert.deepEqual(yamlProblems("# A: b\n"), []));
});
