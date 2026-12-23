// Pure parts of docs/specs/2026-12-23-orchestration-enforcement.md.

import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { field, planDepends, planFiles } from "../../src/lib/plan.ts";
import { validateAutonomy } from "../../src/lib/run.ts";
import { sameActor } from "../../src/lib/verdicts.ts";

describe("plan fields", () => {
  it("reads one line, wrapped lines and nested lists, and stops at the next field", () => {
    const body =
      "### Task 1: x\n- Files: `src/a.ts`,\n  `src/b.ts`\n- **Verify:** `pnpm test`\n- Done when:\n  - one\n  - two\n- Owner: main\n";
    assert.deepEqual(field(body, "Files"), ["`src/a.ts`, `src/b.ts`"]);
    assert.deepEqual(field(body, "Verify"), ["`pnpm test`"]);
    assert.deepEqual(field(body, "Done when"), ["one", "two"]);
    assert.deepEqual(field(body, "Owner"), ["main"]);
    assert.deepEqual(field(body, "Consumes"), []);
  });
  it("dependencies: lists, ranges and bare numbers", () => {
    for (const [text, want] of [
      ["none", []],
      ["None, can start now", []],
      ["n/a", []],
      ["-", []],
      ["<Task n, or none>", []],
      ["Task 1", ["T1"]],
      ["Tasks 1 and 2", ["T1", "T2"]],
      ["Task 1, 2", ["T1", "T2"]],
      ["1, 2.", ["T1", "T2"]],
      ["T1 & T2", ["T1", "T2"]],
      ["Tasks 1, 2, and 3", ["T1", "T2", "T3"]],
      ["Tasks 1-3", ["T1", "T2", "T3"]],
      ["Tasks 1 to 3", ["T1", "T2", "T3"]],
      ["Task 1 (its v2 types), Task 1", ["T1"]],
      ["Task 2 for its types", ["T2"]],
    ] as const)
      assert.deepEqual(planDepends([text]), want, text);
    assert.deepEqual(planDepends([]), []);
    assert.deepEqual(planDepends(["Task 1", "Task 4"]), ["T1", "T4"]);
  });
  it("dependencies that can't be read are an error, not none", () => {
    for (const text of ["the parser", "Task one", "3 types", "Tasks 5-2"])
      assert.throws(() => planDepends([text]), /can't read/, text);
  });
  it("files: notes, labels, line numbers and folders with brackets", () => {
    for (const [items, want] of [
      [["`src/a.ts`, `src/b.ts`"], ["src/a.ts", "src/b.ts"]],
      [["`src/a.ts` (new, uses `foo()`), src/b.ts - create"], ["src/a.ts", "src/b.ts"]],
      [["src/a.ts — edit"], ["src/a.ts"]],
      [
        ["Create: `src/a.ts`", "Modify: `src/b.ts:12-40`"],
        ["src/a.ts", "src/b.ts"],
      ],
      [["app/(auth)/page.tsx"], ["app/(auth)/page.tsx"]],
      [["docs/my file.md"], ["docs/my file.md"]],
      [["src/**, Makefile"], ["src/**", "Makefile"]],
      [["`<path>`, `<path>`"], []],
      [["none"], []],
    ] as const)
      assert.deepEqual(planFiles([...items]), want, items.join());
    assert.throws(() => planFiles(["the parser module"]), /can't read/);
  });
});

describe("names of authors and reviewers", () => {
  it("compares people, not spellings", () => {
    for (const [a, b] of [
      ["codeneym:implementer", "implementer"],
      ["codeneym:implementer", " Implementer (attempt 2)"],
      ["main", "lead"],
      ["Orchestrator", "main thread"],
    ] as const)
      assert.equal(sameActor(a, b), true, `${a} = ${b}`);
    for (const [a, b] of [
      ["codeneym:implementer", "codeneym:reviewer"],
      ["main", "maintainer"],
      ["acme:implementer-frontend", "codeneym:implementer"],
    ] as const)
      assert.equal(sameActor(a, b), false, `${a} ≠ ${b}`);
  });
});

describe("autopilot scope", () => {
  it("refuses the whole project however it's written", () => {
    const c = (scope: string) => ({
      goal: "make it pass",
      predicate: { type: "command", run: "pnpm test" },
      scope: [scope],
      limits: { max_iterations: 5, max_consecutive_failures: 2, deadline: null },
      ceiling: { commits: "none", push: false, install: false, network: false },
      stop_conditions: [],
    });
    for (const s of ["**", "**/*", ".", "./", "./**", "*", "**/**", "C:/x", "C:\\x", "../x", "/x"])
      assert.match(validateAutonomy(c(s)).join(), /scope/, s);
    for (const s of ["src/**", "./src", "*.md", "src/a.ts"]) assert.deepEqual(validateAutonomy(c(s)), [], s);
  });
});
