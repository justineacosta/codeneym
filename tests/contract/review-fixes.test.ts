// Faults that a review of the whole change found, one block for each.

import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { evaluateCommand, type GuardEnv } from "../../src/guard/bash-rules.ts";
import { tokenize } from "../../src/lib/shell-tokenize.ts";
import { classifyCommand } from "../../src/lib/verify-classifier.ts";
import { check, finished, text } from "./checked.ts";
import { A, B } from "./handed-in.ts";
import { RUN, refused, session, W, withRun } from "./session.ts";

const guard = (command: string) =>
  evaluateCommand(command, {
    project: process.cwd(),
    cwd: process.cwd(),
    destructive: "ask",
    protectedBranches: ["main"],
    home: process.cwd(),
    currentBranch: () => "feature/x",
    isDirty: () => true,
    withoutCopy: () => [],
    changed: () => [],
    skip: [],
  } satisfies GuardEnv)?.decision;
const words = (line: string) => tokenize(line).map((s) => s.words);

describe("a check in a worktree leaves the main tree's evidence alone", () => {
  for (const before of [false, true])
    it(`with a shell command ${before ? "before" : "after"} it`, () => {
      const s = session();
      s.edit("src/a.ts", "2\n");
      s.ran("pnpm test");
      const { gen } = s.ledger();
      const wt = s.worktree();
      if (before) s.ran("ls");
      s.ran("pnpm test", { cwd: wt });
      if (!before) s.ran("ls");
      s.cli("ledger", "show", ...s.at());
      assert.equal(s.ledger().gen, gen);
    });
});

describe("$'…' and a `#` in a pattern hide nothing", () => {
  for (const rest of ["rm -rf /", "git push --force origin main"])
    for (const first of ["echo $'it\\'s #'", "[[ $x =~ ^(#|;) ]]"])
      it(`${first} ; ${rest}`, () => assert.ok(guard(`${first} ; ${rest}`)));
  it("`|| true` after it is seen", () => {
    assert.equal(classifyCommand("pytest $'it\\'s #' || true").isVerification, false);
  });
  it("the quoted text is one word", () => {
    assert.deepEqual(words("echo $'it\\'s #'"), [["echo", "it's #"]]);
  });
  it("a comment after `]]` is still one", () => {
    assert.equal(guard("[[ -f x ]] # ; rm -rf /"), undefined);
  });
});

describe("an approval covers what needs approval, and the skills", () => {
  for (const [what, from, to] of [
    ["approval list", "approval_required: [push, deploy]", "approval_required: []"],
    ["skills", "skills: []", "skills: [verify]"],
  ] as const)
    it(what, () => {
      const s = withRun({ init: ["--track", "full"] });
      s.make("T1", A);
      const file = `${RUN}/task-T1.md`;
      s.put(file, s.get(file).replace("approval_required: []", "approval_required: [push, deploy]"));
      s.done(s.cli("run", "approve", ...W, "--note", "yes, do it"));
      assert.ok(s.get(file).includes(from), from);
      s.put(file, s.get(file).replace(from, to));
      refused(s.dispatch("T1"), new RegExp(`^CN_TASK_UNAPPROVED.*${what}`));
    });
  it("a decline that the CLI adds later needs no new one", () => {
    const s = withRun({ init: ["--track", "full"] });
    s.make("T1", A);
    s.done(s.cli("run", "approve", ...W, "--note", "yes, do it"));
    s.done(s.cli("run", "decline", ...W, "--action", "push"));
    const file = `${RUN}/task-T1.md`;
    s.put(file, s.get(file).replace("approval_required: []", "approval_required: [push]"));
    s.done(s.dispatch("T1"));
  });
});

describe("a task with more than 2,000 files", () => {
  it("is current while they are as they were, and stale after a change", () => {
    const first = session();
    for (let i = 0; i <= 2000; i++) first.put(`src/big/f${i}.txt`, `${i}\n`);
    first.git("add", "src");
    first.git("commit", "-q", "-m", "big");
    const s = withRun({ dir: first.dir });
    s.make("T1", "src/**");
    s.work("T1", A, "2\n");
    s.ran("pnpm test");
    s.ran("pnpm test");
    s.approve("T1");
    s.done(s.verified("T1"));
    assert.equal(check(s).by.current!.outcome, "pass", text(s).out);
    s.put("src/big/f7.txt", "changed\n");
    assert.equal(check(s).by.current!.outcome, "stale", text(s).out);
  });
});

describe("output options don't narrow a run", () => {
  for (const narrow of ["pytest -q tests/test_new.py", "pytest -x -vv tests/test_new.py", "pytest -q"])
    it(`a whole run settles the failure of ${narrow}`, () => {
      const s = finished();
      s.ran(narrow, { ok: false });
      assert.equal(check(s).by.checks!.outcome, "fail");
      s.ran("pytest");
      assert.equal(check(s).by.checks!.outcome, "pass", text(s).out);
    });
  it("and a result that couldn't be read", () => {
    const s = finished();
    s.ran("pytest -q | tail -20");
    s.ran("pytest");
    assert.equal(check(s).by.checks!.outcome, "pass", text(s).out);
  });
  it("an option that picks tests still does", () => {
    const s = finished();
    s.ran("pytest -q --lf", { ok: false });
    s.ran("pytest");
    assert.equal(check(s).by.checks!.outcome, "fail");
  });
});

describe("a heredoc with an apostrophe in it", () => {
  it("doesn't hide the check after it", () => {
    assert.equal(classifyCommand("cat <<'EOF' > n.md\nit's done\nEOF\npytest").isVerification, true);
  });
});

describe("a backslash at the end of a line", () => {
  it("joins the two halves of a word", () => {
    assert.deepEqual(words("pytest tests/te\\\nst_a.py"), [["pytest", "tests/test_a.py"]]);
    assert.ok(guard("git push --fo\\\nrce origin main"));
  });
});

describe("a refused closing", () => {
  it("saves neither a finished task number nor a path", () => {
    const s = withRun();
    s.make("T1", B);
    const state = () => JSON.parse(s.get(`${RUN}/state.json`));
    const before = state();
    s.put("spec.md", "x\n");
    refused(
      s.cli(
        ..."workspace update --track full --phase done --task-done 3 --spec spec.md".split(" "),
        ...W,
        ...s.at(),
      ),
      /^CN_RUN_UNFINISHED/,
    );
    assert.deepEqual([state().tasks, state().artifacts], [before.tasks, before.artifacts]);
  });
});
