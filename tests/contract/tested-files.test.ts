// What the ledger keeps about the files a check ran on, through the hooks as Claude Code starts them.

import assert from "node:assert/strict";
import { utimesSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { describe, it } from "node:test";
import { samePlace } from "../../src/lib/paths.ts";
import { type Session, session } from "./session.ts";

const entry = (s: Session, runner = "pnpm test") => s.ledger().tested?.find((t) => t.runner === runner);
const files = (s: Session, runner = "pnpm test") => s.ledger().trees?.[entry(s, runner)!.tree!]?.dirty;

describe("the files of a check", () => {
  it("are kept once per state, with the folder and the generation", () => {
    const s = session();
    s.edit("src/a.ts", "2\n");
    s.ran("pnpm test");
    s.ran("pnpm lint");
    const l = s.ledger();
    assert.deepEqual(
      l.tested!.map((t) => [t.runner, t.gen, t.static]),
      [
        ["pnpm test", 1, undefined],
        ["pnpm lint", 1, true],
      ],
    );
    assert.ok(samePlace(l.tested![0]!.folder, s.dir));
    assert.equal(l.tested![0]!.tree, l.tested![1]!.tree);
    assert.equal(Object.keys(l.trees!).length, 1);
    assert.deepEqual(Object.keys(files(s)!), ["src/a.ts"]);
    const before = files(s)!["src/a.ts"];
    s.edit("src/a.ts", "3\n");
    s.ran("pnpm test");
    s.ran("pnpm lint");
    assert.notEqual(files(s)!["src/a.ts"], before);
    assert.equal(Object.keys(s.ledger().trees!).length, 1, "states nothing refers to are removed");
  });
  it("a failed check takes its entry away", () => {
    const s = session();
    s.ran("pnpm test");
    assert.ok(entry(s));
    s.ran("pnpm test", { ok: false });
    assert.equal(entry(s), undefined);
  });
  it("every check of a line gets one", () => {
    const s = session();
    s.ran("pnpm lint && pnpm test");
    assert.deepEqual(
      s
        .ledger()
        .tested!.map((t) => t.runner)
        .sort(),
      ["pnpm lint", "pnpm test"],
    );
  });
  it("ten are kept, the newest ones, beside those that the config names", () => {
    const s = session({ config: { verify: { areas: [{ paths: ["src/**"], commands: ["main-test"] }] } } });
    s.ran("main-test");
    for (let i = 0; i < 12; i++) s.ran(`pnpm test:${i}`);
    assert.deepEqual(
      s.ledger().tested!.map((t) => t.runner),
      ["main-test", ...Array.from({ length: 10 }, (_, i) => `pnpm test:${i + 2}`)],
    );
  });
  it("a check in a worktree has an entry of its own", () => {
    const s = session();
    const wt = s.worktree();
    s.edit("src/a.ts", "2\n");
    s.ran("pnpm test");
    s.put("src/a.ts", "worker\n", wt);
    s.ran("pnpm test", { cwd: wt });
    const [main, worker] = s.ledger().tested!;
    assert.ok(samePlace(main!.folder, s.dir));
    assert.ok(samePlace(worker!.folder, wt));
    assert.notEqual(main!.tree, worker!.tree);
  });
  it("a waiver keeps the files it was given for", () => {
    const s = session();
    s.edit("src/a.ts", "2\n");
    assert.equal(s.cli("ledger", "waive", ...s.at(), "--reason", "needs the staging server").code, 0);
    const l = s.ledger();
    const w = l.records.at(-1)!;
    assert.ok(w.kind === "waiver" && w.tree);
    assert.deepEqual(Object.keys(l.trees![w.tree]!.dirty), ["src/a.ts"]);
    s.edit("src/a.ts", "3\n");
    s.ran("pnpm test");
    assert.equal(Object.keys(s.ledger().trees!).length, 1, "an older waiver doesn't count any more");
  });
});

describe("files that a check changed", () => {
  const old = (s: Session, p: string) => utimesSync(join(s.dir, p), 1_700_000_000, 1_700_000_000);

  it("right after an edit, file times tell", () => {
    const s = session();
    s.edit("src/b.ts", "2\n");
    old(s, "src/b.ts");
    s.put("src/a.ts", "written by the check\n");
    s.ran("pnpm test", { ms: 1 });
    assert.deepEqual(entry(s)!.rewrote, ["src/a.ts"]);
  });
  it("once it runs by itself, contents tell: the same bytes again are no change", () => {
    const s = session();
    s.edit("src/a.ts", "generated\n");
    s.ran("pnpm test");
    assert.deepEqual(entry(s)!.rewrote, ["src/a.ts"], "too close to the edit to tell apart");
    s.put("src/a.ts", "generated\n");
    s.ran("pnpm test");
    assert.deepEqual(entry(s)!.rewrote, []);
    s.put("src/a.ts", "generated differently\n");
    s.ran("pnpm test", { ms: null });
    assert.deepEqual(entry(s)!.rewrote, ["src/a.ts"], "known without a duration too");
  });
  it("a file put back to its committed content is seen", () => {
    const s = session();
    s.edit("src/a.ts", "2\n");
    s.ran("pnpm test");
    s.put("src/a.ts", "export const a = 1;\n");
    s.ran("pnpm test");
    assert.deepEqual(entry(s)!.rewrote, ["src/a.ts"]);
  });
  it("without a duration, after an edit, it isn't known", () => {
    const s = session();
    s.edit("src/a.ts", "2\n");
    s.ran("pnpm test", { ms: null });
    assert.equal(entry(s)!.rewrote, null);
  });
  it("a check in another folder isn't compared with this one's files", () => {
    const s = session();
    const wt = s.worktree();
    s.edit("src/a.ts", "2\n");
    s.ran("pnpm test");
    s.ran("pnpm test", { cwd: wt, ms: null });
    const worker = s.ledger().tested!.find((t) => samePlace(t.folder, wt));
    assert.equal(worker!.rewrote, null);
  });
});

describe("size", () => {
  it("1,000 changed files in ten different states stay affordable", () => {
    const commands = Array.from({ length: 10 }, (_, i) => `check-${i}`);
    const s = session({ config: { verify: { commands } } });
    for (let i = 0; i < 990; i++) writeFileSync(join(s.dir, "src", `generated-file-${i}.ts`), `${i}\n`);
    for (const [i, c] of commands.entries()) {
      s.put("src/a.ts", `${i}\n`);
      s.ran(c);
    }
    assert.equal(Object.keys(s.ledger().trees!).length, 10);
    const size = JSON.stringify(s.ledger()).length;
    assert.ok(size < 1_500_000, `${size} characters`);
    const began = performance.now();
    s.edit("src/a.ts", "x\n");
    const ms = performance.now() - began;
    assert.ok(ms < 2000, `${ms} ms`);
  });
});
