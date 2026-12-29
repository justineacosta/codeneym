// The files of a run and a work item: one that can't be read is never taken for a missing one, because the
// next command would then replace it. Also: runs that 0.4.0-rc.3 made can be read.

import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { describe, it } from "node:test";
import { makeContext } from "../../src/hooks/common.ts";
import { buildDigest } from "../../src/hooks/session-digest.ts";
import { filled } from "./filled.ts";
import { fixtureRepo, openFixture, RUN_FIXTURES } from "./fixtures.ts";

const CLI = resolve("plugins/codeneym/dist/cli.mjs");
const W = ["--work", "w"];

function cliIn(dir: string) {
  return (...args: string[]) => {
    const r = spawnSync(process.execPath, [CLI, ...args], { cwd: dir, encoding: "utf8" });
    return { code: r.status, out: r.stdout, err: r.stderr };
  };
}
const INIT_RUN = ["run", "init", ...W, "--level", "3", "--playbook", "feature"];
const INIT_WORK = ["workspace", "init", ...W, "--title", "again"];

const DAMAGE: Record<string, (text: string) => string> = {
  "cut off": (t) => t.slice(0, -40),
  empty: () => "",
  "of another schema": (t) => t.replace(/codeneym\.(run|work)\/1/, "codeneym.$1/9"),
  "without its fields": (t) => JSON.stringify({ schema: JSON.parse(t).schema }),
};

describe("a file that can't be read is refused and left alone", () => {
  for (const [name, damage] of Object.entries(DAMAGE)) {
    const commands: Record<string, string[][]> = {
      "run.json": [
        ["run", "show", ...W],
        INIT_RUN,
        ["run", "checkpoint", ...W, "--note", "x"],
        ["task", "graph", ...W],
        ["workspace", "update", ...W, "--status", "done"],
      ],
      "state.json": [
        INIT_WORK,
        ["workspace", "update", ...W, "--phase", "build"],
        INIT_RUN,
        ["task", "graph", ...W],
        ["journal", "show", ...W],
      ],
    };
    for (const [file, list] of Object.entries(commands))
      it(`${file} ${name}`, () => {
        const dir = openFixture("in-progress");
        const path = join(dir, ".codeneym", "run", "w", file);
        const broken = damage(readFileSync(path, "utf8"));
        writeFileSync(path, broken);
        for (const args of list) {
          const r = cliIn(dir)(...args);
          assert.match(r.err, /^CN_STATE_UNREADABLE: .*\.codeneym\/run\/w\//, args.join(" "));
          assert.ok(r.err.includes(file), r.err);
          assert.equal(r.err.trim().split("\n").length, 1);
          assert.equal(r.code, 9, args.join(" "));
          assert.equal(readFileSync(path, "utf8"), broken, args.join(" "));
        }
      });
  }

  it("a file that is really missing can still be created", () => {
    const cli = cliIn(fixtureRepo());
    assert.match(cli("task", "graph", ...W).err, /^CN_WORK_NOT_FOUND/);
    assert.equal(cli(...INIT_WORK).code, 0);
    assert.match(cli("task", "graph", ...W).err, /^CN_RUN_NOT_FOUND/);
    assert.equal(cli(...INIT_RUN).code, 0);
  });
});

describe("commands without --work skip a broken item and say so", () => {
  for (const file of ["run.json", "state.json"])
    it(file, () => {
      const dir = openFixture("in-progress");
      const cli = cliIn(dir);
      assert.equal(cli("workspace", "init", "--work", "other", "--title", "Other").code, 0);
      assert.equal(cli("run", "init", "--work", "other", "--level", "3", "--playbook", "feature").code, 0);
      writeFileSync(join(dir, ".codeneym", "run", "w", file), "{");
      const shown = cli("run", "show");
      assert.equal(shown.code, 0, shown.err);
      assert.match(shown.out, /^Run other/m);
      for (const r of [shown, cli("workspace", "list"), cli("status")]) {
        assert.match(r.out, new RegExp(`WARNING: can't read \\.codeneym/run/w/${file.replace(".", "\\.")}`));
        assert.match(r.out, /other/i);
      }
    });

  it("also when nothing else is left to show", () => {
    const dir = openFixture("in-progress");
    writeFileSync(join(dir, ".codeneym", "run", "w", "run.json"), "{");
    const r = cliIn(dir)("run", "show");
    assert.equal(r.code, 1);
    assert.match(r.out, /No active orchestration run\.\nWARNING: can't read \.codeneym\/run\/w\/run\.json/);
  });

  it("says nothing when all is well, or when a folder is just empty", () => {
    const dir = openFixture("in-progress");
    mkdirSync(join(dir, ".codeneym", "run", "empty"));
    for (const a of [["run", "show"], ["workspace", "list"], ["status"]])
      assert.doesNotMatch(cliIn(dir)(...a).out, /can't read/);
  });
});

describe("the session digest with a broken file", () => {
  for (const file of ["run.json", "state.json"])
    it(`${file}: keeps the digest and names the file`, () => {
      const dir = openFixture("in-progress");
      const digest = () =>
        buildDigest(makeContext({ cwd: dir, session_id: "x" }, "t", { CLAUDE_PROJECT_DIR: dir }), null);
      assert.doesNotMatch(digest(), /can't be read/);
      writeFileSync(join(dir, ".codeneym", "run", "w", file), "{");
      const text = digest();
      assert.match(text, /Evidence gate/);
      assert.ok(text.includes(`.codeneym/run/w/${file} can't be read`), text);
    });
});

describe("runs made by 0.4.0-rc.3", () => {
  for (const name of RUN_FIXTURES)
    it(`${name}: commands that read work`, () => {
      const cli = cliIn(openFixture(name));
      for (const a of [
        ["run", "show"],
        ["run", "show", ...W],
        ["task", "graph", ...W],
        ["task", "conflicts", ...W],
        ["task", "validate", ...W],
        ["journal", "show", ...W],
        ["status"],
        ["workspace", "list"],
      ]) {
        const r = cli(...a);
        assert.equal(r.code, 0, `${a.join(" ")}: ${r.out}${r.err}`);
      }
      assert.match(
        cli("run", "show").out,
        name === "collected"
          ? /T1 {2}\[IMPLEMENTED_NOT_VERIFIED\]/
          : /T1 {2}\[VERIFIED\][\s\S]*T2 {2}\[IN_PROGRESS\]/,
      );
    });
  it("their commit ids and hashes fit the repository", () => {
    const dir = openFixture("collected");
    const at = ["--task", "T1", "--base", "HEAD"];
    assert.equal(cliIn(dir)("verdict", "check", ...W, ...at).code, 0);
  });
});

describe("two commands at the same moment", () => {
  /** Started together; resolves to what each printed. */
  const together = (dir: string, ...commands: string[][]) =>
    Promise.all(
      commands.map(
        (args) =>
          new Promise<{ code: number | null; out: string; err: string }>((done) => {
            const c = spawn(process.execPath, [CLI, ...args], { cwd: dir });
            let out = "";
            let err = "";
            c.stdout.on("data", (d) => (out += d));
            c.stderr.on("data", (d) => (err += d));
            c.on("close", (code) => done({ code, out, err }));
          }),
      ),
    );
  const started = () => {
    const dir = fixtureRepo();
    const cli = cliIn(dir);
    cli(...INIT_WORK);
    cli(...INIT_RUN);
    cli("task", "new", ...W, "--id", "T1", "--title", "T1", "--files", "src/a.ts", "--objective", "x");
    const path = join(dir, ".codeneym", "run", "w", "task-T1.md");
    writeFileSync(path, filled(readFileSync(path, "utf8")));
    assert.equal(cli("task", "dispatch", ...W, "--id", "T1").code, 0);
    return dir;
  };
  const status = (dir: string) => {
    const run = JSON.parse(readFileSync(join(dir, ".codeneym", "run", "w", "run.json"), "utf8"));
    const header = readFileSync(join(dir, ".codeneym", "run", "w", "task-T1.md"), "utf8");
    assert.match(header, new RegExp(`^status: ${run.tasks.T1.status}$`, "m"), "contract and run agree");
    return run.tasks.T1.status;
  };
  const set = (to: string) => ["task", "set-status", ...W, "--id", "T1", "--status", to, "--reason", "x"];

  it("never leave the same status twice", async () => {
    for (let i = 0; i < 20; i++) {
      const dir = started();
      const [blocked, failed] = await together(dir, set("BLOCKED"), set("FAILED"));
      const left = [blocked!, failed!].filter((r) => r.out.includes("IN_PROGRESS →")).length;
      assert.equal(left, 1, `${blocked!.out}${blocked!.err}${failed!.out}${failed!.err}`);
      // FAILED → BLOCKED is allowed, BLOCKED → FAILED isn't.
      assert.equal(status(dir), "BLOCKED");
      if (failed!.code !== 0) assert.match(failed!.err, /^CN_TASK_TRANSITION/);
    }
  });
  it("a result is collected once", async () => {
    for (let i = 0; i < 10; i++) {
      const dir = started();
      writeFileSync(
        join(dir, ".codeneym", "run", "w", "task-T1-result.md"),
        "---\nschema: codeneym.result/1\ntask: T1\nstatus: IMPLEMENTED_NOT_VERIFIED\nagent: codeneym:implementer\nfiles_changed: []\n---\n\n## Summary\nDone.\n\n## Evidence\n- green: ok\n",
      );
      const collect = ["task", "collect", ...W, "--id", "T1"];
      const both = await together(dir, collect, collect);
      assert.deepEqual(both.map((r) => r.code).sort(), [0, 8]);
      assert.equal(status(dir), "IMPLEMENTED_NOT_VERIFIED");
    }
  });
});
