// Capability index (Stage 3.1): builds from frontmatter; dangling names, duplicate triggers and
// bad enums are reported; the shipped plugin's index is clean and within budget.

import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, it } from "node:test";
import { buildIndex, INDEX_TOKEN_BUDGET, indexTokens, renderIndex } from "../../src/lib/capabilities.ts";

function fixture(): string {
  const root = mkdtempSync(join(tmpdir(), "cn-cap-"));
  mkdirSync(join(root, "skills", "build"), { recursive: true });
  mkdirSync(join(root, "skills", "release"), { recursive: true });
  mkdirSync(join(root, "agents"));
  mkdirSync(join(root, "playbooks"));
  mkdirSync(join(root, "orchestration"));
  writeFileSync(
    join(root, "skills", "build", "SKILL.md"),
    "---\nname: build\ndescription: Use when building.\nmetadata:\n  phase: build\n---\n# Build\n",
  );
  writeFileSync(
    join(root, "skills", "release", "SKILL.md"),
    "---\nname: release\ndescription: Release.\ndisable-model-invocation: true\n---\n# Release\n",
  );
  writeFileSync(
    join(root, "agents", "implementer.md"),
    "---\nname: implementer\ndescription: Implements.\ntools: Read, Edit\n---\nbody\n",
  );
  writeFileSync(
    join(root, "orchestration", "delegate.md"),
    "---\nname: delegate\npurpose: How to delegate.\nread_at: build\n---\n# Delegate\n",
  );
  writeFileSync(
    join(root, "playbooks", "feature.md"),
    "---\nname: feature\nsummary: New behaviour.\ntriggers: [add a feature, new endpoint]\nanti_triggers: [rename only]\nmin_level: 2\ndefault_track: standard\nskills: [build, ghost]\nagents: [implementer, Explore, phantom]\nmodules: [delegate, nowhere]\nparallel: optional\nnext: [ship, feature]\n---\n# Feature\n",
  );
  writeFileSync(
    join(root, "playbooks", "refactor.md"),
    "---\nname: refactor\nsummary: Same behaviour, new structure.\ntriggers: [Add a  feature, restructure]\nmin_level: 9\ndefault_track: standard\nparallel: sometimes\n---\n# Refactor\n",
  );
  return root;
}

describe("capability index", () => {
  it("reads skills, agents, playbooks and modules from frontmatter", () => {
    const ix = buildIndex(fixture());
    assert.deepEqual(
      ix.skills.map((s) => [s.name, s.modelInvocable, s.phase]),
      [
        ["build", true, "build"],
        ["release", false, ""],
      ],
    );
    assert.equal(ix.agents[0]!.tools, "Read, Edit");
    assert.deepEqual(
      ix.playbooks.map((p) => p.name),
      ["feature", "refactor"],
    );
    assert.equal(ix.modules[0]!.readAt, "build");
  });
  it("reports dangling names, duplicate triggers, bad enums and self-handoff", () => {
    const all = buildIndex(fixture()).problems.join("\n");
    for (const re of [
      /feature: names unknown skill ghost/,
      /feature: names unknown agent phantom/,
      /feature: names unknown module nowhere/,
      /feature: next names unknown playbook ship/,
      /feature: next cannot name itself/,
      /trigger "Add a {2}feature" is used by both feature and refactor/,
      /refactor: min_level must be 0–4/,
      /refactor: parallel must be/,
    ])
      assert.match(all, re);
    assert.doesNotMatch(all, /unknown agent Explore/, "built-in agents are allowed");
  });
  it("renders a compact index", () => {
    const text = renderIndex(buildIndex(fixture()));
    assert.match(
      text,
      /- feature \(L2\+, standard, parallel optional\): New behaviour\. Triggers: add a feature; new endpoint\. Not for: rename only\./,
    );
    assert.match(text, /Model-invocable .*: build\n/);
    assert.match(text, / {2}- release: Release\./);
  });
  it("the shipped plugin index is clean and within budget", () => {
    const ix = buildIndex("plugins/codeneym");
    assert.deepEqual(ix.problems, []);
    assert.ok(indexTokens(ix) <= INDEX_TOKEN_BUDGET, `~${indexTokens(ix)} tokens`);
  });
  it("the routing module lists every playbook and announces the route before the index is read", () => {
    const text = readFileSync("plugins/codeneym/orchestration/routing.md", "utf8").replace(/\s+/g, " ");
    const listed = /The playbooks are: ([^.]+)\./.exec(text)?.[1]?.split(", ").sort();
    const shipped = buildIndex("plugins/codeneym").playbooks.map((p) => p.name);
    assert.deepEqual(listed, shipped.sort());
    const steps = text.slice(text.indexOf("## Procedure"));
    assert.ok(steps.indexOf("Announce now") < steps.indexOf("cli capabilities"));
    const skill = readFileSync("plugins/codeneym/skills/orchestrate/SKILL.md", "utf8");
    const route = skill.slice(skill.indexOf("2. **Route.**"));
    assert.ok(route.indexOf("announce the `ROUTE:` line") < route.indexOf("cli capabilities"));
  });
});
